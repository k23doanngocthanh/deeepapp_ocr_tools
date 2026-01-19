import os
from ultralytics import YOLO
from pathlib import Path
import cv2
import numpy as np

class LayoutService:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(LayoutService, cls).__new__(cls)
            cls._instance.model = None
        return cls._instance

    def initialize(self, model_path=None):
        if self.model is None:
            if model_path is None:
                # Default to nano model for speed, will download if not exists
                # Store in backend/models directory
                backend_dir = Path(__file__).parent.parent.parent
                models_dir = backend_dir / 'models' / 'yolo'
                models_dir.mkdir(parents=True, exist_ok=True)
                
                model_path = str(models_dir / 'yolov8n.pt')
                
                # If file doesn't exist, YOLO will download to current dir, then we might want to move it?
                # Actually YOLO automatically handles 'yolov8n.pt' by downloading to current dir.
                # Let's just use 'yolov8n.pt' and let ultralytics handle cache.
                model_path = 'yolov8n.pt' 

            print(f"Loading YOLO model: {model_path}")
            self.model = YOLO(model_path)
    
    def analyze(self, image_path, conf=0.25):
        """
        Analyze image layout using YOLO
        return: list of detected objects
        """
        if self.model is None:
            self.initialize()
            
        results = self.model(image_path, conf=conf)
        
        detected_objects = []
        
        for result in results:
            boxes = result.boxes
            for box in boxes:
                # Bounding box
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                
                # Confidence
                confidence = float(box.conf[0])
                
                # Class
                cls_id = int(box.cls[0])
                class_name = result.names[cls_id]
                
                detected_objects.append({
                    "bbox": {
                        "x": x1,
                        "y": y1,
                        "width": x2 - x1,
                        "height": y2 - y1
                    },
                    "label": class_name,
                    "confidence": confidence,
                    "type": "object" 
                })
                
        return detected_objects
