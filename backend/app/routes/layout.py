from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.services.layout_service import LayoutService
from app.services.yolo_trainer import YOLOTrainer
from app.models import Project, Image
from pathlib import Path
import os
import json

layout_bp = Blueprint('layout', __name__)
layout_service = LayoutService()

@layout_bp.route('/analyze/<image_id>', methods=['POST'])
@jwt_required()
def analyze_image(image_id):
    current_user_id = get_jwt_identity()
    
    # Fetch image and verify ownership via project
    image = Image.query.get_or_404(image_id)
    project = Project.query.get(image.project_id)
    
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403
    
    # Image path in DB might be absolute or relative
    # Assuming it is valid absolute path from upload logic
    if not os.path.exists(image.path):
        return jsonify({"msg": "Image file not found"}), 404
        
    try:
        # Run YOLO analysis
        # conf threshold can be passed via query param
        conf = float(request.args.get('conf', 0.25))
        objects = layout_service.analyze(image.path, conf=conf)
        
        return jsonify({
            "image_id": image_id,
            "objects": objects,
            "count": len(objects)
        }), 200
        
    except Exception as e:
        return jsonify({"msg": f"Layout analysis failed: {str(e)}"}), 500

@layout_bp.route('/train/<project_id>', methods=['POST'])
@jwt_required()
def train_layout_model(project_id):
    # Check permissions
    project = Project.query.get_or_404(project_id)
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403
        
    try:
        data = request.get_json() or {}
        epochs = data.get('epochs', 50)
        trainer = YOLOTrainer(project_id)
        job_id = trainer.start_training(current_app._get_current_object(), epochs=int(epochs))
        
        return jsonify({
            "msg": "Training started",
            "jobId": job_id
        }), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"msg": str(e)}), 500

@layout_bp.route('/jobs', methods=['GET'])
@jwt_required()
def list_jobs():
    backend_dir = Path(__file__).parent.parent.parent
    jobs_dir = backend_dir / 'training_jobs' / 'yolo'
    
    jobs = []
    if jobs_dir.exists():
        for job_folder in jobs_dir.iterdir():
            if job_folder.is_dir():
                info_path = job_folder / 'job_info.json'
                if info_path.exists():
                    try:
                        with open(info_path, 'r') as f:
                            jobs.append(json.load(f))
                    except: pass
    
    # Sort by date
    jobs.sort(key=lambda x: x.get('updated_at', ''), reverse=True)
    return jsonify(jobs), 200

@layout_bp.route('/status/<job_id>', methods=['GET'])
@jwt_required()
def job_status(job_id):
    backend_dir = Path(__file__).parent.parent.parent
    job_dir = backend_dir / 'training_jobs' / 'yolo' / job_id
    info_path = job_dir / 'job_info.json'
    
    if not info_path.exists():
        return jsonify({"msg": "Job not found"}), 404
        
    with open(info_path, 'r') as f:
        info = json.load(f)
        
    return jsonify(info), 200

@layout_bp.route('/export/onnx/<job_id>', methods=['POST'])
@jwt_required()
def export_onnx(job_id):
    """
    Export fine-tuned YOLO model to ONNX.
    ---
    tags:
      - Layout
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
            source_weights:
              type: string
      404:
        description: Job or weights not found
      500:
        description: Export failed
    """
    try:
        from app.services.yolo_trainer import YOLOTrainer
        from glob import glob
        from pathlib import Path
        import os
        from ultralytics import YOLO
        
        backend_dir = Path(__file__).parent.parent.parent
        job_dir = backend_dir / 'training_jobs' / 'yolo' / job_id
        
        if not job_dir.exists():
            return jsonify({'msg': 'Job not found'}), 404
            
        weights_dir = job_dir / 'train_result' / 'weights'
        best_pt = weights_dir / 'best.pt'
        
        if not best_pt.exists():
             return jsonify({'msg': f'Best weights not found at {best_pt}. Training might be incomplete.'}), 404
            
        # Export
        model = YOLO(str(best_pt))
        path = model.export(format='onnx')
        
        return jsonify({
            'success': True,
            'onnx_path': str(path),
            'source_weights': str(best_pt)
        }), 200
        
    except Exception as e:
        return jsonify({'msg': f"YOLO Export failed: {str(e)}"}), 500

@layout_bp.route('/export/default-onnx', methods=['POST'])
@jwt_required()
def export_default_yolo():
    """Export default YOLOv8n model to ONNX"""
    try:
        from ultralytics import YOLO
        from pathlib import Path
        
        backend_dir = Path(__file__).parent.parent.parent
        models_dir = backend_dir / 'models' / 'yolo'
        models_dir.mkdir(parents=True, exist_ok=True)
        
        model_path = models_dir / 'yolov8n.pt'
        
        # Load model (downloads if not exists)
        model = YOLO(str(model_path) if model_path.exists() else 'yolov8n.pt')
        
        # Move pt to models dir if not there
        if not model_path.exists():
             model.save(str(model_path))
             
        # Export
        path = model.export(format='onnx')
        
        return jsonify({
            'success': True, 
            'onnx_path': str(path),
            'job_id': 'default'
        }), 200
    except Exception as e:
        return jsonify({'msg': str(e)}), 500

@layout_bp.route('/download/<job_id>/<file_type>', methods=['GET'])
def download_model_file(job_id, file_type):
    """
    Download exported YOLO model.
    ---
    tags:
      - Layout
    parameters:
      - name: job_id
        in: path
        type: string
        required: true
      - name: file_type
        in: path
        type: string
        required: true
        description: 'onnx' or 'weights'
    responses:
      200:
        description: File download
    """
    try:
        from flask import send_file
        from pathlib import Path
            
        backend_dir = Path(__file__).parent.parent.parent
        
        if job_id == 'default':
             # Default model handling
             # Assuming export saved it next to pt file
             models_dir = backend_dir / 'models' / 'yolo'
             if file_type == 'onnx':
                 file_path = models_dir / 'yolov8n.onnx' # Ultralytics exports to same name.ext
                 filename = "yolov8n.onnx"
             elif file_type == 'weights':
                 file_path = models_dir / 'yolov8n.pt'
                 filename = "yolov8n.pt"
             else:
                 return jsonify({'msg': 'Invalid file type'}), 400
                 
             if not file_path.exists():
                  # Try CWD fallback if ultralytics saved there
                  file_path = Path.cwd() / filename
                  if not file_path.exists():
                      return jsonify({'msg': 'File not found. Please export first.'}), 404
             
             return send_file(file_path, as_attachment=True, download_name=filename)
        
        # ... existing logic for jobs ...
        job_dir = backend_dir / 'training_jobs' / 'yolo' / job_id
        weights_dir = job_dir / 'train_result' / 'weights'
        
        if file_type == 'onnx':
            file_path = weights_dir / 'best.onnx'
            filename = f"yolo_model_{job_id.split('_')[-1]}.onnx"
        elif file_type == 'weights':
            file_path = weights_dir / 'best.pt'
            filename = f"yolo_best_{job_id.split('_')[-1]}.pt"
        else:
            return jsonify({'msg': 'Invalid file type'}), 400
            
        if not file_path.exists():
             return jsonify({'msg': 'File not found. Please export first.'}), 404
             
        return send_file(file_path, as_attachment=True, download_name=filename)
        
    except Exception as e:
        return jsonify({'msg': str(e)}), 500
