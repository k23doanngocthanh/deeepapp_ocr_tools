from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models import Image, BBox, Project
from app.services.ocr_service import get_ocr_service
import os

ocr_bp = Blueprint('ocr', __name__)

@ocr_bp.route('/predict', methods=['POST'])
@jwt_required()
def predict_text():
    data = request.get_json()
    image_id = data.get('imageId')
    bbox_ids = data.get('bboxIds', []) # List of bbox IDs to process
    
    if not image_id:
        return jsonify({"msg": "Image ID required"}), 400
        
    image = Image.query.get_or_404(image_id)
    
    # Check ownership
    project = Project.query.get(image.project_id)
    current_user_id = get_jwt_identity()
    if project.user_id != current_user_id:
         return jsonify({"msg": "Unauthorized"}), 403
         
    # Filter bboxes
    bboxes_to_process = []
    if bbox_ids:
        bboxes_to_process = [b for b in image.bboxes if b.id in bbox_ids]
    else:
        # Process all that don't have text? or all pending?
        # Let's default to all pending (no text)
        bboxes_to_process = [b for b in image.bboxes if not b.text]
    
    if not bboxes_to_process:
        return jsonify({"msg": "No bounding boxes to process"}), 400
        
    # Get image path
    # Image path in DB might be full URL "http://localhost:5000/uploads/..."
    # We need local file path.
    # Convert URL to local path
    filename = os.path.basename(image.path)
    local_path = os.path.join(current_app.config['UPLOAD_FOLDER'], filename)
    
    if not os.path.exists(local_path):
        return jsonify({"msg": "Image file not found on server"}), 404
        
    # Run OCR
    try:
        service = get_ocr_service()
        bbox_dicts = [b.to_dict() for b in bboxes_to_process]
        results = service.recognize_text(local_path, bbox_dicts)
        
        # Update Database
        updated_bboxes = []
        for res in results:
            bbox = BBox.query.get(res['id'])
            if bbox:
                bbox.text = res['text']
                bbox.confidence = res['confidence']
                
                # Update ocr_data
                current_data = bbox.ocr_data or {}
                if 'ocr_updates' in res:
                    current_data.update(res['ocr_updates'])
                # Re-assign to trigger update
                bbox.ocr_data = dict(current_data)
                
                updated_bboxes.append(bbox.to_dict())
        
        db.session.commit()
        
        return jsonify(updated_bboxes), 200
        
    except Exception as e:
        return jsonify({"msg": f"OCR failed: {str(e)}"}), 500
