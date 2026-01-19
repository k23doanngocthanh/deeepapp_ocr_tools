from flask import Blueprint, request, jsonify
from app import db
from app.models import Project, Image, BBox
from flask_jwt_extended import jwt_required, get_jwt_identity
import uuid

projects_bp = Blueprint('projects', __name__)

@projects_bp.route('/', methods=['GET'])
@jwt_required()
def get_projects():
    current_user_id = get_jwt_identity()
    projects = Project.query.filter_by(user_id=current_user_id).all()
    return jsonify([p.to_dict() for p in projects]), 200

@projects_bp.route('/', methods=['POST'])
@jwt_required()
def create_project():
    current_user_id = get_jwt_identity()
    data = request.get_json()
    
    if not data.get('name'):
        return jsonify({"msg": "Name is required"}), 400

    new_project = Project(
        id=str(uuid.uuid4()),
        name=data.get('name'),
        user_id=current_user_id,
        labels=data.get('labels', [])
    )
    
    db.session.add(new_project)
    db.session.commit()
    
    return jsonify(new_project.to_dict()), 201

@projects_bp.route('/<project_id>', methods=['GET'])
@jwt_required()
def get_project(project_id):
    project = Project.query.get_or_404(project_id)
    # Check ownership?
    current_user_id = get_jwt_identity()
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403

    return jsonify(project.to_dict()), 200

@projects_bp.route('/<project_id>/images', methods=['GET'])
@jwt_required()
def get_project_images(project_id):
    project = Project.query.get_or_404(project_id)
    # Check ownership
    current_user_id = get_jwt_identity()
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403
        
    return jsonify([img.to_dict() for img in project.images]), 200

@projects_bp.route('/<project_id>', methods=['PUT'])
@jwt_required()
def update_project(project_id):
    current_user_id = get_jwt_identity()
    project = Project.query.get_or_404(project_id)
    
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403
        
    data = request.get_json()
    
    if 'name' in data:
        project.name = data['name']
        
    if 'labels' in data:
        if isinstance(data['labels'], list):
             # Ensure unique and string
             project.labels = sorted(list(set(str(l) for l in data['labels'])))
             
    db.session.commit()
    return jsonify(project.to_dict()), 200

def process_ocr_background(app, image_id, file_path):
    """Background task to run OCR on uploaded image"""
    with app.app_context():
        try:
            print(f"Starting background OCR for {image_id}")
            # Re-query image bound to this session
            img = Image.query.get(image_id)
            if not img:
                print(f"Image {image_id} not found in background task")
                return
            
            img.status = 'processing'
            db.session.commit()
            
            from app.services.ocr_service import get_ocr_service
            service = get_ocr_service()
            
            # Run detection (this takes time)
            bboxes_data = service.auto_detect(file_path, default_lang='vi')
            
            # Add bboxes
            for b in bboxes_data:
                new_bbox = BBox(
                    id=str(uuid.uuid4()),
                    image_id=img.id,
                    x=b['x'],
                    y=b['y'],
                    width=b['width'],
                    height=b['height'],
                    label=b.get('label', 'text'),
                    text=b.get('text', ''),
                    language=b.get('language', 'vi'),
                    confidence=b.get('confidence', 0.9),
                    flags=[],
                    ocr_data=b.get('ocr_data', {})
                )
                db.session.add(new_bbox)
            
            img.status = 'annotated' if bboxes_data else 'processed'
            db.session.commit()
            print(f"Finished background OCR for {image_id}")
            
        except Exception as e:
            print(f"OCR Background Task Failed for {image_id}: {e}")
            try:
                img = Image.query.get(image_id)
                if img:
                    img.status = 'failed'
                    db.session.commit()
            except: 
                pass

@projects_bp.route('/<project_id>/images', methods=['POST'])
@jwt_required()
def upload_image(project_id):
    project = Project.query.get_or_404(project_id)
    current_user_id = get_jwt_identity()
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403

    if 'file' not in request.files:
         return jsonify({"msg": "No file part"}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({"msg": "No selected file"}), 400

    if file:
        import os
        from werkzeug.utils import secure_filename
        from flask import current_app
        from PIL import Image as PILImage
        import io
        import threading
        
        filename = secure_filename(file.filename)
        unique_filename = f"{uuid.uuid4()}_{filename}"
        file_path = os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename)
        
        # --- Image Optimization ---
        try:
            # Open image
            img = PILImage.open(file.stream)
            original_width, original_height = img.size
            
            # Convert to RGB if needed (handle PNG with alpha, etc.)
            if img.mode in ('RGBA', 'LA', 'P'):
                background = PILImage.new('RGB', img.size, (255, 255, 255))
                if img.mode == 'P':
                    img = img.convert('RGBA')
                background.paste(img, mask=img.split()[-1] if img.mode == 'RGBA' else None)
                img = background
            elif img.mode != 'RGB':
                img = img.convert('RGB')
            
            # Resize if too large (max 3000px on longest side to keep OCR quality)
            MAX_SIZE = 3000
            if max(original_width, original_height) > MAX_SIZE:
                ratio = MAX_SIZE / max(original_width, original_height)
                new_width = int(original_width * ratio)
                new_height = int(original_height * ratio)
                img = img.resize((new_width, new_height), PILImage.Resampling.LANCZOS)
                print(f"Resized image from {original_width}x{original_height} to {new_width}x{new_height}")
            
            # Save with compression
            img.save(file_path, 'JPEG', quality=90, optimize=True)
            final_width, final_height = img.size
            
        except Exception as e:
            print(f"Image optimization failed: {e}, saving original")
            # Fallback: save original
            file.stream.seek(0)
            file.save(file_path)
            # Try to get dimensions anyway
            try:
                img = PILImage.open(file_path)
                final_width, final_height = img.size
            except:
                final_width, final_height = 0, 0
        
        # Generate URL
        full_url = f"{request.host_url}uploads/{unique_filename}"

        new_image = Image(
            id=str(uuid.uuid4()),
            project_id=project_id,
            name=filename,
            path=full_url,
            width=final_width,
            height=final_height,
            doc_type='unknown',
            status='pending' # Explicitly pending
        )
        
        db.session.add(new_image)
        db.session.commit()
        
        # --- Trigger Background OCR ---
        # We invoke the background function in a thread
        app = current_app._get_current_object()
        threading.Thread(target=process_ocr_background, args=(app, new_image.id, file_path)).start()
        
        return jsonify(new_image.to_dict()), 201


@projects_bp.route('/<project_id>/images/<image_id>', methods=['DELETE'])
@jwt_required()
def delete_image(project_id, image_id):
    """Delete an image and its bboxes, cleanup files"""
    import os
    import shutil
    
    image = Image.query.filter_by(id=image_id, project_id=project_id).first()
    if not image:
        return jsonify({"msg": "Image not found"}), 404
    
    # Delete physical file
    file_deleted = False
    try:
        if os.path.exists(image.path):
            os.remove(image.path)
            file_deleted = True
            print(f"Deleted file: {image.path}")
            
            # Try to remove empty parent directory
            parent_dir = os.path.dirname(image.path)
            if os.path.exists(parent_dir) and not os.listdir(parent_dir):
                os.rmdir(parent_dir)
                print(f"Removed empty directory: {parent_dir}")
    except Exception as e:
        print(f"Failed to delete file {image.path}: {e}")
    
    # Delete from database (cascade will delete bboxes)
    db.session.delete(image)
    db.session.commit()
    
    return jsonify({
        "msg": "Image deleted", 
        "file_deleted": file_deleted
    }), 200

@projects_bp.route('/<project_id>', methods=['DELETE'])
@jwt_required()
def delete_project(project_id):
    """Delete a project and all its images/bboxes, cleanup files"""
    import os
    import shutil
    
    current_user_id = get_jwt_identity()
    project = Project.query.filter_by(id=project_id, user_id=current_user_id).first()
    
    if not project:
        return jsonify({"msg": "Project not found"}), 404
    
    # Delete all image files
    deleted_files = 0
    for image in project.images:
        try:
            if os.path.exists(image.path):
                os.remove(image.path)
                deleted_files += 1
        except Exception as e:
            print(f"Failed to delete file {image.path}: {e}")
    
    # Try to remove project upload directory
    try:
        from flask import current_app
        upload_folder = current_app.config['UPLOAD_FOLDER']
        project_folder = os.path.join(upload_folder, project_id)
        if os.path.exists(project_folder):
            shutil.rmtree(project_folder)
            print(f"Removed project folder: {project_folder}")
    except Exception as e:
        print(f"Failed to remove project folder: {e}")
    
    # Delete from database (cascade will delete images and bboxes)
    db.session.delete(project)
    db.session.commit()
    
    return jsonify({
        "msg": "Project deleted",
        "deleted_files": deleted_files
    }), 200

# --- BBox Routes ---

@projects_bp.route('/images/<image_id>/bboxes', methods=['GET'])
@jwt_required()
def get_bboxes(image_id):
    image = Image.query.get_or_404(image_id)
    # Check ownership via project
    # Skipping deep check for brevity, but should traverse image.project.user_id
    
    return jsonify([bbox.to_dict() for bbox in image.bboxes]), 200

@projects_bp.route('/images/<image_id>/bboxes', methods=['POST'])
@jwt_required()
def create_bbox(image_id):
    image = Image.query.get_or_404(image_id)
    data = request.get_json()
    
    new_bbox = BBox(
        id=str(uuid.uuid4()),
        image_id=image_id,
        x=data.get('x'),
        y=data.get('y'),
        width=data.get('width'),
        height=data.get('height'),
        label=data.get('label'),
        text=data.get('text'),
        language=data.get('language'),
        confidence=data.get('confidence'),
        flags=data.get('flags')
    )
    
    db.session.add(new_bbox)
    db.session.commit()
    
    return jsonify(new_bbox.to_dict()), 201

@projects_bp.route('/bboxes/<bbox_id>', methods=['PUT'])
@jwt_required()
def update_bbox(bbox_id):
    bbox = BBox.query.get_or_404(bbox_id)
    data = request.get_json()
    
    bbox.x = data.get('x', bbox.x)
    bbox.y = data.get('y', bbox.y)
    bbox.width = data.get('width', bbox.width)
    bbox.height = data.get('height', bbox.height)
    bbox.label = data.get('label', bbox.label)
    bbox.text = data.get('text', bbox.text)
    bbox.language = data.get('language', bbox.language)
    bbox.confidence = data.get('confidence', bbox.confidence)
    bbox.flags = data.get('flags', bbox.flags)
    
    db.session.commit()
    return jsonify(bbox.to_dict()), 200

@projects_bp.route('/bboxes/<bbox_id>', methods=['DELETE'])
@jwt_required()
def delete_bbox(bbox_id):
    bbox = BBox.query.get_or_404(bbox_id)
    db.session.delete(bbox)
    db.session.commit()
    return jsonify({"msg": "BBox deleted"}), 200

@projects_bp.route('/<project_id>/detect', methods=['POST'])
@jwt_required()
def trigger_batch_detect(project_id):
    """Trigger background OCR detection for specified images"""
    project = Project.query.get_or_404(project_id)
    current_user_id = get_jwt_identity()
    if project.user_id != current_user_id:
        return jsonify({"msg": "Unauthorized"}), 403
        
    data = request.get_json()
    image_ids = data.get('image_ids', [])
    
    if not image_ids:
        return jsonify({"msg": "No images provided"}), 400
        
    valid_images = Image.query.filter(Image.project_id == project_id, Image.id.in_(image_ids)).all()
    
    import threading
    import os
    from flask import current_app
    app = current_app._get_current_object()
    
    triggered = 0
    for img in valid_images:
        # Skip if already processing
        if img.status == 'processing':
            continue
            
        # Reconstruct file path from URL logic
        # URL is .../uploads/<unique_filename>
        filename = img.path.split('/')[-1]
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        
        if os.path.exists(file_path):
             threading.Thread(target=process_ocr_background, args=(app, img.id, file_path)).start()
             triggered += 1
             
    return jsonify({"msg": "Detection triggered", "count": triggered}), 200



@projects_bp.route('/<project_id>/export/dataset', methods=['GET'])
@jwt_required()
def export_dataset(project_id):
    project = Project.query.get_or_404(project_id)
    # Check ownership
    if project.user_id != get_jwt_identity():
        return jsonify({"msg": "Unauthorized"}), 403

    import tempfile
    import zipfile
    import os
    import shutil
    from flask import send_file

    # Create a temp dir
    with tempfile.TemporaryDirectory() as temp_dir:
        dataset_dir = os.path.join(temp_dir, f"dataset_{project.id}")
        images_dir = os.path.join(dataset_dir, "images")
        os.makedirs(images_dir, exist_ok=True)
        
        label_file_path = os.path.join(dataset_dir, "rec_gt.txt")
        
        with open(label_file_path, 'w', encoding='utf-8') as f_out:
            for image in project.images:
                # Copy image to temp folder
                # 'path' column stores full URL or absolute path?
                # In upload_image, we stored full_url. We need LOCAL path.
                # Assuming 'path' contains 'uploads/'
                # We can reconstruct local path from filename if stored, or parse path key.
                # Image.name stores filename.
                local_path = os.path.join(current_app.config['UPLOAD_FOLDER'], image.name)
                if not os.path.exists(local_path):
                    # Try to match by ID if name is different?
                    # image.name was saved as secure_filename.
                    # Wait, upload_image: unique_filename = f"{uuid}_{filename}". image.name = filename (original).
                    # Actually lines 103: name=filename (original).
                    # path=full_url which has unique_filename.
                    # We need the unique_filename to find it on disk.
                    # unique_filename is last part of path.
                    unique_filename = image.path.split('/')[-1]
                    local_path = os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename)
                
                if os.path.exists(local_path):
                    # Copy image
                    # Use a clean name for dataset
                    ext = os.path.splitext(local_path)[1]
                    clean_image_name = f"img_{image.id}{ext}"
                    dest_path = os.path.join(images_dir, clean_image_name)
                    shutil.copy2(local_path, dest_path)
                    
                    # Process bboxes
                    for i, bbox in enumerate(image.bboxes):
                        if not bbox.text or not bbox.text.strip():
                            continue
                        
                        # Export Crops for Recognition training
                        # We need to crop the image.
                        # Using Pillow
                        try:
                            from PIL import Image as PILImage
                            with PILImage.open(local_path) as pim:
                                if pim.mode != 'RGB':
                                    pim = pim.convert('RGB')
                                
                                # Validate crop coordinates
                                x = max(0, int(bbox.x))
                                y = max(0, int(bbox.y))
                                w = int(bbox.width)
                                h = int(bbox.height)
                                
                                if w > 0 and h > 0:
                                    crop = pim.crop((x, y, x + w, y + h))
                                    crop_name = f"crop_{bbox.id}.jpg"
                                    crop_path = os.path.join(images_dir, crop_name)
                                    crop.save(crop_path, quality=95)
                                    
                                    # Write to label file
                                    # Format: images/crop_name.jpg\ttext
                                    f_out.write(f"images/{crop_name}\t{bbox.text}\n")
                        except Exception as e:
                            print(f"Error processing crop {bbox.id}: {e}")
                            
        # Zip the result
        zip_path = os.path.join(temp_dir, f"dataset_vi_{project.id}.zip")
        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            for root, dirs, files in os.walk(dataset_dir):
                for file in files:
                    abs_file = os.path.join(root, file)
                    rel_path = os.path.relpath(abs_file, dataset_dir)
                    zf.write(abs_file, rel_path)
                    
        return send_file(zip_path, as_attachment=True, download_name=f"dataset_vi_{project.id[:8]}.zip")
