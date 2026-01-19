import os
import paddle
# Fix OpenMP conflict
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

from PIL import Image

# Monkey patch for Pillow 10+ (Required for VietOCR)
if not hasattr(Image, 'ANTIALIAS'):
    Image.ANTIALIAS = Image.Resampling.LANCZOS

from paddleocr import PaddleOCR
from vietocr.tool.predictor import Predictor
from vietocr.tool.config import Cfg

# Monkey patch can stay, though ONNX might not need it, harmless to keep
try:
    if not hasattr(paddle.inference.Config, 'set_optimization_level'):
        def set_optimization_level(self, level):
            pass
        paddle.inference.Config.set_optimization_level = set_optimization_level
except Exception:
    pass

class OCRService:
    def __init__(self):
        # Initialize PaddleOCR for English using standard inference (CPU)
        # KMP_DUPLICATE_LIB_OK handles the OpenMP crash
        # Downgraded to 2.7.3 for stability
        self.paddle_en = PaddleOCR(use_angle_cls=False, lang='en')
        
        # Initialize VietOCR for Vietnamese
        config = Cfg.load_config_from_name('vgg_transformer')
        config['device'] = 'cpu' # Force CPU
        self.vietocr = Predictor(config)
    
    def recognize_text(self, image_path, bboxes, language='vi'):
        """
        Run OCR on specific bboxes in an image.
        image_path: Path to the full image.
        bboxes: List of bbox dictionaries {id, x, y, width, height...}
        language: 'vi', 'en', or 'mix'
        """
        results = []
        try:
            full_image = Image.open(image_path).convert('RGB')
            img_w, img_h = full_image.size
        except Exception as e:
            print(f"Error opening image: {e}")
            return []

        for bbox in bboxes:
            try:
                # Crop logic
                x, y, w, h = bbox['x'], bbox['y'], bbox['width'], bbox['height']
                
                # Ensure valid crop
                if w <= 0 or h <= 0:
                    continue
                
                # Add padding
                padding = 4
                c_x1 = max(0, int(x) - padding)
                c_y1 = max(0, int(y) - padding)
                c_x2 = min(img_w, int(x + w) + padding)
                c_y2 = min(img_h, int(y + h) + padding)
                    
                crop = full_image.crop((c_x1, c_y1, c_x2, c_y2))
                
                text = ""
                conf = 0.0
                ocr_updates = {} # To merge into ocr_data
                
                # If language is VI, run VietOCR
                if language == 'vi' or language == 'mix':
                    res_vi = self.vietocr.predict(crop)
                    ocr_updates['vi'] = res_vi
                    ocr_updates['vi_conf'] = 0.9
                    if language == 'vi':
                        text = res_vi
                        conf = 0.9
                
                # If language is EN, run Paddle (crop mode)
                if language == 'en' or language == 'mix':
                    import numpy as np
                    crop_np = np.array(crop)
                    res = self.paddle_en.ocr(crop_np, cls=False)
                    # result: [[[[[x1,y1]...], ("text", conf)]]]
                    paddle_text = ""
                    paddle_conf = 0.0
                    
                    if res and res[0]:
                        text_parts = []
                        total_conf = 0
                        count = 0
                        for line in res[0]:
                            text_parts.append(line[1][0])
                            total_conf += line[1][1]
                            count += 1
                        paddle_text = " ".join(text_parts)
                        paddle_conf = total_conf / count if count > 0 else 0
                    
                    ocr_updates['en'] = paddle_text
                    ocr_updates['en_conf'] = paddle_conf
                    
                    if language == 'en':
                        text = paddle_text
                        conf = paddle_conf

                results.append({
                    'id': bbox['id'],
                    'text': text,
                    'confidence': conf,
                    'ocr_updates': ocr_updates
                })
                
            except Exception as e:
                print(f"Error processing bbox {bbox.get('id')}: {e}")
                continue
                
        return results

    def fast_detect(self, image_path):
        """
        Fast detection only - no recognition.
        Returns bounding boxes without text content.
        Much faster than auto_detect.
        """
        detected_bboxes = []
        try:
            import numpy as np
            import cv2
            
            # Load image as numpy array
            img = cv2.imread(image_path)
            if img is None:
                print(f"Failed to load image: {image_path}")
                return []
            
            # Use PaddleOCR text detector
            dt_boxes, _ = self.paddle_en.text_detector(img)
            
            if dt_boxes is None or len(dt_boxes) == 0:
                return []
                
            for box in dt_boxes:
                # box is numpy array of 4 points [[x1,y1], [x2,y2], [x3,y3], [x4,y4]]
                # Convert to list if needed
                if isinstance(box, np.ndarray):
                    box = box.tolist()
                    
                # Convert polygon to x, y, w, h
                xs = [p[0] for p in box]
                ys = [p[1] for p in box]
                x_min = min(xs)
                y_min = min(ys)
                x_max = max(xs)
                y_max = max(ys)
                width = x_max - x_min
                height = y_max - y_min
                
                detected_bboxes.append({
                    'x': x_min,
                    'y': y_min,
                    'width': width,
                    'height': height,
                    'confidence': 0.9  # Detection confidence
                })
                
        except Exception as e:
            print(f"Fast detect failed: {e}")
            import traceback
            traceback.print_exc()
            
        return detected_bboxes

    def auto_detect(self, image_path, default_lang='vi'):
        """
        Run full auto-detection on an image.
        1. Use PaddleOCR for Text Detection.
        2. If lang='en', use Paddle's recognition.
        3. If lang='vi', crop and use VietOCR.
        """
        detected_bboxes = []
        try:
            # Run PaddleOCR (Det + Rec + Cls)
            # We run Rec for EN anyway to check it, or just Det?
            # User said "Use paddle for detection... vietocr for ocr (vi)".
            # If we run regular paddle ocr it gives both.
            # Disable CLS to avoid optimization level error
            result = self.paddle_en.ocr(image_path, cls=False)
            
            full_image = Image.open(image_path).convert('RGB')
            img_w, img_h = full_image.size

            if not result or not result[0]:
                return []
                
            for line in result[0]:
                # line structure: [ [[x1,y1],[x2,y2],[x3,y3],[x4,y4]], ("text", conf) ]
                box = line[0]
                txt_obj = line[1]
                paddle_text = txt_obj[0]
                paddle_conf = txt_obj[1]
                
                # Convert polygon to x, y, w, h
                # box is list of 4 points. 
                xs = [p[0] for p in box]
                ys = [p[1] for p in box]
                x_min = min(xs)
                y_min = min(ys)
                x_max = max(xs)
                y_max = max(ys)
                width = x_max - x_min
                height = y_max - y_min
                
                # Save both results
                ocr_data = {
                    'en': paddle_text,
                    'en_conf': paddle_conf,
                    'vi': '',
                    'vi_conf': 0.0
                }
                
                final_text = paddle_text
                final_conf = paddle_conf
                
                try:
                    # Crop logic for VietOCR with padding
                    padding = 4
                    c_x1 = max(0, int(x_min) - padding)
                    c_y1 = max(0, int(y_min) - padding)
                    c_x2 = min(img_w, int(x_max) + padding)
                    c_y2 = min(img_h, int(y_max) + padding)
                    
                    crop = full_image.crop((c_x1, c_y1, c_x2, c_y2))
                    viet_text = self.vietocr.predict(crop)
                    
                    ocr_data['vi'] = viet_text
                    ocr_data['vi_conf'] = 0.9 # Placeholder
                    
                    if default_lang == 'vi' and viet_text.strip():
                        # print(f"DEBUG: Using VietOCR text")
                        final_text = viet_text
                        final_conf = 0.9
                    # else:
                        # print(f"DEBUG: Fallback to Paddle")
                        
                except Exception as e:
                    error_msg = f"Error: {str(e)}"
                    print(f"VietOCR failed on crop: {e}")
                    ocr_data['vi'] = error_msg
                
                # logic to determine final text and language
                final_lang = 'en' # Default to EN (Paddle)
                vi_result = ocr_data.get('vi', '')
                
                if default_lang == 'vi' and vi_result and vi_result.strip():
                    final_text = vi_result
                    final_conf = 0.9
                    final_lang = 'vi'
                
                detected_bboxes.append({
                    'x': x_min,
                    'y': y_min,
                    'width': width,
                    'height': height,
                    'text': final_text,
                    'confidence': final_conf,
                    'label': 'text',
                    'language': final_lang,
                    'ocr_data': ocr_data
                })
                
        except Exception as e:
            print(f"Auto detect failed: {e}")
            
        return detected_bboxes

# Global instance
ocr_service = None

def get_ocr_service():
    global ocr_service
    if ocr_service is None:
        ocr_service = OCRService()
    return ocr_service
