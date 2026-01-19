import os
import shutil
import yaml
import json
import threading
from pathlib import Path
from datetime import datetime
from ultralytics import YOLO
from app.models import Project, Image, BBox, db

class YOLOTrainer:
    def __init__(self, project_id):
        self.project_id = project_id
        self.timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        self.job_id = f"yolo_train_{project_id}_{self.timestamp}"
        
        # Paths
        backend_dir = Path(__file__).parent.parent.parent
        self.jobs_base_dir = backend_dir / 'training_jobs' / 'yolo'
        self.job_dir = self.jobs_base_dir / self.job_id
        
        self.data_dir = self.job_dir / 'dataset'
        self.images_dir = self.data_dir / 'images'
        self.labels_dir = self.data_dir / 'labels'
        
        # Create directories
        self.job_dir.mkdir(parents=True, exist_ok=True)
        (self.images_dir / 'train').mkdir(parents=True, exist_ok=True)
        (self.images_dir / 'val').mkdir(parents=True, exist_ok=True)
        (self.labels_dir / 'train').mkdir(parents=True, exist_ok=True)
        (self.labels_dir / 'val').mkdir(parents=True, exist_ok=True)
        
        self.job_info_path = self.job_dir / 'job_info.json'
        
    def update_status(self, status, message=None, **kwargs):
        info = {}
        if self.job_info_path.exists():
            try:
                with open(self.job_info_path, 'r') as f:
                    info = json.load(f)
            except: pass
            
        info.update({
            'job_id': self.job_id,
            'project_id': self.project_id,
            'status': status,
            'updated_at': datetime.now().isoformat(),
            **kwargs
        })
        if message:
            info['message'] = message
            
        with open(self.job_info_path, 'w') as f:
            json.dump(info, f, indent=2)

    def prepare_dataset(self, app):
        with app.app_context():
            self.update_status('preparing', 'Collecting data...')
            
            project = Project.query.get(self.project_id)
            images = Image.query.filter_by(project_id=self.project_id).all()
            
            if not images:
                raise ValueError("No images found")

            # Collect labels
            label_map = {}
            labels_list = []
            
            if project.labels:
                labels_list = project.labels
            else:
                # Scan all bboxes
                all_bboxes = BBox.query.join(Image).filter(Image.project_id == self.project_id).all()
                labels_list = sorted(list(set([b.label for b in all_bboxes])))
                
            for idx, label in enumerate(labels_list):
                label_map[label] = idx
                
            # Valid images (must have valid path)
            valid_images = [img for img in images if os.path.exists(img.path)]
            
            if not valid_images:
                raise ValueError("No valid image files found")
            
            # Split
            import random
            random.shuffle(valid_images)
            split_idx = int(len(valid_images) * 0.8)
            train_imgs = valid_images[:split_idx]
            val_imgs = valid_images[split_idx:]
            
            if not val_imgs and len(train_imgs) > 1:
                # Force at least 1 val image if possible
                val_imgs = [train_imgs.pop()]
            
            def process_set(img_list, split_name):
                for img in img_list:
                    # Copy image
                    ext = os.path.splitext(img.path)[1]
                    # Clean filename
                    new_img_name = f"{img.id}{ext}"
                    dest_img_path = self.images_dir / split_name / new_img_name
                    shutil.copy2(img.path, dest_img_path)
                    
                    # Create label file
                    label_file_path = self.labels_dir / split_name / f"{img.id}.txt"
                    
                    bboxes = BBox.query.filter_by(image_id=img.id).all()
                    with open(label_file_path, 'w') as f:
                        for bbox in bboxes:
                            if bbox.label not in label_map:
                                continue # Skip unknown labels
                                
                            cls_id = label_map[bbox.label]
                            
                            # Normalize xywh
                            dw = 1.0 / img.width
                            dh = 1.0 / img.height
                            
                            w = bbox.width
                            h = bbox.height
                            x = bbox.x
                            y = bbox.y
                            
                            # Center
                            cx = x + w / 2.0
                            cy = y + h / 2.0
                            
                            # Normalize
                            cx *= dw
                            cy *= dh
                            w *= dw
                            h *= dh
                            
                            # Clip to 0-1
                            cx = max(0, min(1, cx))
                            cy = max(0, min(1, cy))
                            w = max(0, min(1, w))
                            h = max(0, min(1, h))
                            
                            f.write(f"{cls_id} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}\n")
                            
            process_set(train_imgs, 'train')
            process_set(val_imgs, 'val')
            
            # Create data.yaml
            yaml_content = {
                'path': str(self.data_dir.resolve()), # Absolute path required
                'train': 'images/train',
                'val': 'images/val',
                'nc': len(labels_list),
                'names': labels_list
            }
            
            with open(self.data_dir / 'data.yaml', 'w') as f:
                yaml.dump(yaml_content, f)
                
            self.update_status('prepared', 'Dataset ready', labels=labels_list)
            return str(self.data_dir / 'data.yaml')

    def start_training(self, app, epochs=50):
        # Capture context
        def train_task():
            try:
                yaml_path = self.prepare_dataset(app)
                
                self.update_status('running', 'Training started')
                
                # Load YOLO model
                backend_dir = Path(__file__).parent.parent.parent
                model_pt = backend_dir / 'models' / 'yolo' / 'yolov8n.pt'
                
                # Check if we should load local or download
                load_path = 'yolov8n.pt'
                if model_pt.exists():
                    load_path = str(model_pt)
                
                model = YOLO(load_path)
                
                # Train
                try:
                    # Ultralytics train creates its own logging
                    # We can't easily capture stdout to file like subprocess unless we wrap it
                    # But it saves results to project/name
                    results = model.train(
                        data=yaml_path,
                        epochs=epochs,
                        imgsz=640,
                        project=str(self.job_dir),
                        name='train_result',
                        exist_ok=True,
                        device='cpu' # Force CPU
                    )
                    self.update_status('completed', 'Training finished')
                except Exception as e:
                    raise e
                
            except Exception as e:
                import traceback
                traceback.print_exc()
                self.update_status('failed', f"Error: {str(e)}")
                
        thread = threading.Thread(target=train_task)
        thread.start()
        return self.job_id
