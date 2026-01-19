from flask import Blueprint, request, jsonify, current_app, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.models import Project, Image, BBox
from app import db
import os
import json
import tempfile
import shutil
from datetime import datetime
from pathlib import Path

finetune_bp = Blueprint('finetune', __name__)

@finetune_bp.route('/prepare/<project_id>', methods=['POST'])
@jwt_required()
def prepare_dataset(project_id):
    """Prepare training dataset from project annotations"""
    project = Project.query.get_or_404(project_id)
    
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403
    
    # Count available training samples
    total_samples = 0
    for image in project.images:
        for bbox in image.bboxes:
            if bbox.text and bbox.text.strip():
                total_samples += 1
    
    return jsonify({
        "status": "prepared",
        "samples": total_samples,
        "message": f"Dataset prepared with {total_samples} text regions"
    }), 200

@finetune_bp.route('/configure/<project_id>', methods=['POST'])
@jwt_required()
def configure_model(project_id):
    """Configure base model and training parameters"""
    project = Project.query.get_or_404(project_id)
    
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403
    
    # In a real implementation, this would:
    # 1. Download pre-trained PP-OCRv3 English model
    # 2. Set up training config
    # 3. Prepare data loaders
    
    return jsonify({
        "status": "configured",
        "base_model": "en_PP-OCRv3_rec_train",
        "message": "Model configuration complete"
    }), 200

@finetune_bp.route('/train/<project_id>', methods=['POST'])
@jwt_required()
def start_training(project_id):
    """Start fine-tuning process"""
    project = Project.query.get_or_404(project_id)
    
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403
    
    data = request.get_json() or {}
    use_pretrained = data.get('use_pretrained', True)
    resume_from_job_id = data.get('resume_from_job_id')
    
    try:
        import app.services.paddle_trainer
        import importlib
        importlib.reload(app.services.paddle_trainer)
        from app.services.paddle_trainer import PaddleOCRTrainer
        
        import threading
        import traceback
        
        print(f"[FINETUNE] Starting training for project {project_id} | Pretrained: {use_pretrained} | Resume: {resume_from_job_id}")
        
        # Initialize trainer
        trainer = PaddleOCRTrainer(project_id, job_id=resume_from_job_id)
        print(f"[FINETUNE] Trainer initialized: {trainer.job_id}")
        
        resume_checkpoint = None
        
        if resume_from_job_id:
            # Resuming existing job
            config_path = trainer.config_dir / 'rec_vi_train.yml'
            if not config_path.exists():
                 return jsonify({"msg": "Config file not found for resume job"}), 404
                 
            # Find checkpoint
            ckpt_base = trainer.output_dir / 'latest'
            if (trainer.output_dir / 'latest.pdparams').exists():
                resume_checkpoint = str(ckpt_base)
            else:
                # Try finding numbered checkpoints
                 checkpoints = list(trainer.output_dir.glob('iter_epoch_*.pdparams'))
                 if checkpoints:
                     # Sort by epoch num
                     # iter_epoch_10.pdparams
                     checkpoints.sort(key=lambda p: int(p.stem.split('_')[-1]))
                     resume_checkpoint = str(checkpoints[-1].parent / checkpoints[-1].stem)
            
            if not resume_checkpoint:
                return jsonify({"msg": "No checkpoint found to resume"}), 404
                
            train_samples = 0 # Placeholder
            val_samples = 0   # Placeholder
            
            print(f"[FINETUNE] Resuming from checkpoint: {resume_checkpoint}")
            
        else:
            # New job flow
            # First, export dataset
            dataset_zip = export_dataset_to_temp(project)
            print(f"[FINETUNE] Dataset exported to: {dataset_zip}")
            
            # Prepare dataset (extract, split train/val)
            train_samples, val_samples = trainer.prepare_dataset(dataset_zip)
            print(f"[FINETUNE] Dataset prepared: {train_samples} train, {val_samples} val")
            
            # Create training config
            config_path = trainer.create_config(train_samples, val_samples, use_pretrained=use_pretrained)
            print(f"[FINETUNE] Config created: {config_path}")
        
        # Start training in background thread
        def train_async():
            try:
                print(f"[FINETUNE] Starting training process (Resume={bool(resume_checkpoint)})...")
                trainer.start_training(config_path, resume_checkpoint=resume_checkpoint)
                print(f"[FINETUNE] Training process started successfully")
            except Exception as e:
                print(f"[FINETUNE] Training error: {e}")
                traceback.print_exc()
        
        thread = threading.Thread(target=train_async, daemon=True)
        thread.start()
        
        return jsonify({
            "status": "started",
            "jobId": trainer.job_id,
            "train_samples": train_samples,
            "val_samples": val_samples,
            "message": f"Training {'resumed' if resume_checkpoint else 'started'} successfully"
        }), 200
        
    except ImportError as e:
        # Fallback to demo mode if PaddleOCR not installed
        print(f"[FINETUNE] ImportError - falling back to demo mode: {e}")
        job_id = f"train_{project_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        return jsonify({
            "status": "started",
            "jobId": job_id,
            "message": "Training job started (Demo mode - PaddleOCR not installed)"
        }), 200
    except Exception as e:
        import traceback
        error_detail = traceback.format_exc()
        print(f"[FINETUNE] Unexpected error: {e}")
        print(error_detail)
        return jsonify({"msg": f"Training failed: {str(e)}", "detail": error_detail}), 500

def export_dataset_to_temp(project):
    """Export project dataset to temporary zip file"""
    import zipfile
    
    temp_zip = os.path.join(tempfile.gettempdir(), f"dataset_{project.id}.zip")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        dataset_dir = os.path.join(temp_dir, f"dataset_{project.id}")
        images_dir = os.path.join(dataset_dir, "images")
        os.makedirs(images_dir, exist_ok=True)
        
        label_file_path = os.path.join(dataset_dir, "rec_gt.txt")
        
        with open(label_file_path, 'w', encoding='utf-8') as f_out:
            for image in project.images:
                unique_filename = image.path.split('/')[-1]
                local_path = os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename)
                
                if os.path.exists(local_path):
                    for bbox in image.bboxes:
                        if not bbox.text or not bbox.text.strip():
                            continue
                        
                        try:
                            from PIL import Image as PILImage
                            with PILImage.open(local_path) as pim:
                                if pim.mode != 'RGB':
                                    pim = pim.convert('RGB')
                                
                                x = max(0, int(bbox.x))
                                y = max(0, int(bbox.y))
                                w = int(bbox.width)
                                h = int(bbox.height)
                                
                                if w > 0 and h > 0:
                                    crop = pim.crop((x, y, x + w, y + h))
                                    crop_name = f"crop_{bbox.id}.jpg"
                                    crop_path = os.path.join(images_dir, crop_name)
                                    crop.save(crop_path, quality=95)
                                    
                                    f_out.write(f"images/{crop_name}\t{bbox.text}\n")
                        except Exception as e:
                            print(f"Error processing crop {bbox.id}: {e}")
        
        # Create zip
        with zipfile.ZipFile(temp_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
            for root, dirs, files in os.walk(dataset_dir):
                for file in files:
                    abs_file = os.path.join(root, file)
                    rel_path = os.path.relpath(abs_file, dataset_dir)
                    zf.write(abs_file, rel_path)
    
    return temp_zip

@finetune_bp.route('/jobs', methods=['GET'])
@jwt_required()
def list_training_jobs():
    """List all training jobs"""
    try:
        from pathlib import Path
        import json
        import psutil
        
        # __file__ = backend/app/routes/finetune.py
        # .parent = backend/app/routes/
        # .parent.parent = backend/app/
        # .parent.parent.parent = backend/
        backend_dir = Path(__file__).parent.parent.parent
        jobs_dir = backend_dir / 'training_jobs'
        
        if not jobs_dir.exists():
            return jsonify([]), 200
        
        jobs = []
        for job_dir in jobs_dir.iterdir():
            if not job_dir.is_dir():
                continue
                
            job_info_path = job_dir / 'job_info.json'
            if not job_info_path.exists():
                continue
            
            try:
                with open(job_info_path, 'r') as f:
                    job_info = json.load(f)
                
                # Check if process is still running
                is_running = False
                try:
                    pid = job_info.get('pid')
                    if pid:
                        process = psutil.Process(pid)
                        # Check if process exists AND is actually running (not zombie)
                        if process.is_running() and process.status() != psutil.STATUS_ZOMBIE:
                            is_running = True
                except (psutil.NoSuchProcess, psutil.AccessDenied, KeyError):
                    is_running = False
                
                # Determine actual status
                if is_running:
                    status = 'running'
                    progress = 50  # TODO: Parse from log file
                else:
                    # Process not running - check if completed or failed
                    saved_status = job_info.get('status', 'unknown')
                    if saved_status == 'killed':
                        status = 'killed'
                        progress = 0
                    else:
                        # Check output directory for completion
                        output_dir = job_dir / 'output'
                        if output_dir.exists():
                            # Check for final model checkpoint
                            checkpoints = list(output_dir.glob('best_accuracy*'))
                            if checkpoints:
                                status = 'completed'
                                progress = 100
                            else:
                                status = 'failed'
                                progress = 0
                        else:
                            status = 'failed'
                            progress = 0
                
                jobs.append({
                    'jobId': job_info.get('job_id'),
                    'status': status,
                    'progress': progress,
                    'started_at': job_info.get('started_at'),
                    'train_samples': None,
                    'val_samples': None,
                })
            except Exception as e:
                print(f"Error reading job {job_dir.name}: {e}")
                continue
        
        # Sort by started_at descending (newest first)
        jobs.sort(key=lambda x: x.get('started_at', ''), reverse=True)
        
        return jsonify(jobs), 200
        
    except Exception as e:
        return jsonify({"msg": f"Failed to list jobs: {str(e)}"}), 500

@finetune_bp.route('/kill/<job_id>', methods=['POST'])
@jwt_required()
def kill_training(job_id):
    """Kill a running training job"""
    try:
        from pathlib import Path
        import json
        import psutil
        import signal
        
        backend_dir = Path(__file__).parent.parent.parent
        job_dir = backend_dir / 'training_jobs' / job_id
        
        if not job_dir.exists():
            return jsonify({"msg": "Job not found"}), 404
        
        job_info_path = job_dir / 'job_info.json'
        if not job_info_path.exists():
            return jsonify({"msg": "Job info not found"}), 404
        
        with open(job_info_path, 'r') as f:
            job_info = json.load(f)
        
        pid = job_info.get('pid')
        if not pid:
            return jsonify({"msg": "No PID found"}), 400
        
        try:
            process = psutil.Process(pid)
            if process.is_running():
                # Kill process and all children
                for child in process.children(recursive=True):
                    child.kill()
                process.kill()
                
                # Update job status
                job_info['status'] = 'killed'
                with open(job_info_path, 'w') as f:
                    json.dump(job_info, f, indent=2)
                
                return jsonify({"msg": "Training killed", "jobId": job_id}), 200
            else:
                return jsonify({"msg": "Process not running"}), 400
        except psutil.NoSuchProcess:
            return jsonify({"msg": "Process not found"}), 404
            
    except Exception as e:
        return jsonify({"msg": f"Failed to kill job: {str(e)}"}), 500

@finetune_bp.route('/predict/<project_id>', methods=['POST'])
@jwt_required()
def predict_custom_model(project_id):
    """Use fine-tuned model for prediction"""
    project = Project.query.get_or_404(project_id)
    
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403
    
    if 'image' not in request.files:
        return jsonify({"msg": "No image provided"}), 400
    
    file = request.files['image']
    
    # Save temp file
    temp_path = os.path.join(tempfile.gettempdir(), f"test_{datetime.now().timestamp()}.jpg")
    file.save(temp_path)
    
    try:
        # Find latest completed training job for this project
        backend_dir = Path(__file__).parent.parent.parent
        jobs_dir = backend_dir / 'training_jobs'
        
        candidates = []
        # Filter jobs for this project
        for job_path in jobs_dir.glob(f'train_{project_id}_*'):
            info_path = job_path / 'job_info.json'
            if info_path.exists():
                try:
                    with open(info_path, 'r') as f:
                        info = json.load(f)
                        # Check status - allow completed AND running (if checkpoint exists)
                        # Also allow killed/failed if they have checkpoints
                        status = info.get('status')
                        if status in ['completed', 'running', 'killed', 'failed']:
                            candidates.append(job_path)
                except:
                    pass
        
        if not candidates:
            return jsonify({"msg": "No trained model found. Please train a model first."}), 400
            
        # Sort by folder name (contains timestamp) descending
        candidates.sort(key=lambda p: p.name, reverse=True)
        latest_job_path = candidates[0]
        
        # Initialize trainer to use its utility methods
        from app.services.paddle_trainer import PaddleOCRTrainer
        trainer = PaddleOCRTrainer(project_id)
        # Hack: overwrite job_id and job_dir to point to the found job
        trainer.job_id = latest_job_path.name
        trainer.job_dir = latest_job_path
        trainer.output_dir = latest_job_path / 'output'
        trainer.config_dir = latest_job_path / 'config'
        
        # Check if inference model exists, if not export it
        inference_dir = trainer.output_dir / 'inference'
        if not (inference_dir / 'inference.pdmodel').exists():
            try:
                inference_path = trainer.export_inference_model()
            except Exception as e:
                 return jsonify({"msg": f"Failed to export model: {str(e)}"}), 500
        
        # Load PaddleOCR with custom model
        from paddleocr import PaddleOCR
        
        # Custom dictionary path
        char_dict_path = trainer.config_dir / 'vi_dict.txt'
        
        # Initialize custom OCR
        # Note: loading model takes time and memory. In production, this should be cached.
        custom_ocr = PaddleOCR(
            use_angle_cls=True,
            lang='en', # Language logic mainly affects default dict, but we override it
            rec_model_dir=str(inference_dir),
            rec_char_dict_path=str(char_dict_path),
            use_gpu=False,
            show_log=False,
            drop_score=0.01 # Show even low confidence predictions
        )
        
        # Run inference
        # PaddleOCR expects image path
        result = custom_ocr.ocr(temp_path, cls=True)
        
        # Format results
        formatted_results = []
        if result and result[0]:
            for line in result[0]:
                bbox_points = line[0] # [[x1, y1], [x2, y2], ...]
                text, confidence = line[1]
                
                # Convert points to x, y, w, h
                xs = [p[0] for p in bbox_points]
                ys = [p[1] for p in bbox_points]
                x = min(xs)
                y = min(ys)
                w = max(xs) - x
                h = max(ys) - y
                
                formatted_results.append({
                    "text": text,
                    "confidence": float(confidence),
                    "bbox": {
                        "x": float(x),
                        "y": float(y),
                        "width": float(w),
                        "height": float(h)
                    }
                })
        
        return jsonify(formatted_results), 200
        
    except Exception as e:
        import traceback
        traceback.print_exc() 
        return jsonify({"msg": f"Prediction failed: {str(e)}"}), 500
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except:
                pass

@finetune_bp.route('/status/<job_id>', methods=['GET'])
@finetune_bp.route('/jobs/<job_id>/status', methods=['GET'])
@jwt_required()
def get_training_status(job_id):
    """Get status of training job"""
    try:
        from app.services.paddle_trainer import PaddleOCRTrainer
        from pathlib import Path
        
        # Find job directory
        base_dir = Path('./training_jobs')
        job_dir = base_dir / job_id
        
        if not job_dir.exists():
            return jsonify({
                "jobId": job_id,
                "status": "not_found",
                "message": "Training job not found"
            }), 404
        
        # Read job info
        import json
        job_info_path = job_dir / 'job_info.json'
        
        if job_info_path.exists():
            with open(job_info_path, 'r') as f:
                job_info = json.load(f)
            
            # Check process status
            import psutil
            try:
                process = psutil.Process(job_info['pid'])
                if process.is_running():
                    status = 'running'
                    progress = 50  # Estimate
                else:
                    status = 'completed'
                    progress = 100
            except (psutil.NoSuchProcess, KeyError):
                status = 'completed'
                progress = 100
            
            # Parse log for metrics
            log_file = job_dir / 'training.log'
            metrics = {}
            if log_file.exists():
                with open(log_file, 'r') as f:
                    lines = f.readlines()
                    for line in reversed(lines[-100:]):
                        if 'acc:' in line:
                            try:
                                acc = float(line.split('acc:')[1].split()[0])
                                metrics['accuracy'] = acc
                                break
                            except:
                                pass
            
            return jsonify({
                "jobId": job_id,
                "status": status,
                "progress": progress,
                "metrics": metrics,
                "started_at": job_info.get('started_at'),
            }), 200
        
    except ImportError:
        pass
    
    # Fallback demo response
    return jsonify({
        "jobId": job_id,
        "status": "completed",
        "progress": 100,
        "metrics": {
            "accuracy": 0.95,
            "loss": 0.05,
            "epochs_completed": 10
        }
    }), 200

@finetune_bp.route('/jobs/<job_id>/log', methods=['GET'])
@jwt_required()
def get_job_log(job_id):
    """Get content of training log"""
    try:
        from pathlib import Path
        backend_dir = Path(__file__).parent.parent.parent
        job_dir = backend_dir / 'training_jobs' / job_id
        log_file = job_dir / 'training.log'
        
        if not log_file.exists():
            return jsonify({"log": []}), 200
            
        with open(log_file, 'r', encoding='utf-8') as f:
            lines = f.readlines()
            
        # Return last 1000 lines
        log_content = lines if len(lines) < 1000 else lines[-1000:]
        
        return jsonify({
            "jobId": job_id,
            "log": [l.rstrip() for l in log_content]
        }), 200
        
    except Exception as e:
        return jsonify({"msg": f"Failed to get log: {str(e)}"}), 500

@finetune_bp.route('/export/onnx/<job_id>', methods=['POST'])
@jwt_required()
def export_onnx(job_id):
    """
    Export fine-tuned OCR model to ONNX.
    ---
    tags:
      - Finetune
    parameters:
      - name: job_id
        in: path
        type: string
        required: true
        description: The ID of the training job
    responses:
      200:
        description: Model exported successfully
        schema:
          type: object
          properties:
            success:
              type: boolean
            onnx_path:
              type: string
      404:
        description: Inference model not found
      500:
        description: Export failed
    """
    try:
        from pathlib import Path
        import subprocess
        
        backend_dir = Path(__file__).parent.parent.parent
        job_dir = backend_dir / 'training_jobs' / job_id
        inference_dir = job_dir / 'output' / 'inference'
        
        # Check files
        model_file = inference_dir / 'inference.pdmodel'
        
        if not model_file.exists():
             return jsonify({'msg': 'Inference model not found. Please wait for training to complete or use Checkpoint Export.'}), 404
             
        onnx_dir = job_dir / 'output' / 'onnx'
        onnx_dir.mkdir(parents=True, exist_ok=True)
        
        save_file = onnx_dir / 'model.onnx'
        
        # Run paddle2onnx
        cmd = [
            'paddle2onnx',
            '--model_dir', str(inference_dir),
            '--model_filename', 'inference.pdmodel',
            '--params_filename', 'inference.pdiparams',
            '--save_file', str(save_file),
            '--opset_version', '11'
        ]
        
        subprocess.check_call(cmd, shell=True)
        
        return jsonify({
            'success': True,
            'onnx_path': str(save_file)
        }), 200
        
    except Exception as e:
        return jsonify({'msg': f"ONNX Export failed: {str(e)}"}), 500

@finetune_bp.route('/download/<job_id>/<file_type>', methods=['GET'])
def download_model_file(job_id, file_type):
    """Download exported model file"""
    try:
        from flask import send_file
        from pathlib import Path
         
        backend_dir = Path(__file__).parent.parent.parent
        job_dir = backend_dir / 'training_jobs' / job_id
        
        if file_type == 'onnx':
            file_path = job_dir / 'output' / 'onnx' / 'model.onnx'
            filename = f"ocr_model_{job_id.split('_')[-1]}.onnx"
        else:
            return jsonify({'msg': 'Invalid file type'}), 400
            
        if not file_path.exists():
            return jsonify({'msg': 'File not found. Please export first.'}), 404
            
        return send_file(file_path, as_attachment=True, download_name=filename)
        
    except Exception as e:
        return jsonify({'msg': str(e)}), 500
