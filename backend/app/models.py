from datetime import datetime
from . import db

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.String(36), primary_key=True)  # UUID
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    avatar = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    projects = db.relationship('Project', backref='owner', lazy=True)

    def to_dict(self):
        return {
            'id': self.id,
            'email': self.email,
            'name': self.name,
            'avatar': self.avatar
        }

class Project(db.Model):
    __tablename__ = 'projects'
    id = db.Column(db.String(36), primary_key=True) # UUID
    name = db.Column(db.String(150), nullable=False)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    labels = db.Column(db.JSON, nullable=True) # List of allowed labels for this project

    images = db.relationship('Image', backref='project', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'labels': self.labels,
            'createdAt': self.created_at.isoformat(),
            'updatedAt': self.updated_at.isoformat()
        }

class Image(db.Model):
    __tablename__ = 'images'
    id = db.Column(db.String(36), primary_key=True) # UUID
    project_id = db.Column(db.String(36), db.ForeignKey('projects.id'), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    path = db.Column(db.String(500), nullable=False) # URL or File path
    width = db.Column(db.Integer, nullable=False)
    height = db.Column(db.Integer, nullable=False)
    doc_type = db.Column(db.String(50), nullable=True)
    status = db.Column(db.String(20), default='pending') # pending, annotated, reviewed
    
    bboxes = db.relationship('BBox', backref='image', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'path': self.path,
            'width': self.width,
            'height': self.height,
            'docType': self.doc_type,
            'status': self.status,
            'bboxes': [bbox.to_dict() for bbox in self.bboxes]
        }

class BBox(db.Model):
    __tablename__ = 'bboxes'
    id = db.Column(db.String(36), primary_key=True) # UUID
    image_id = db.Column(db.String(36), db.ForeignKey('images.id'), nullable=False)
    x = db.Column(db.Float, nullable=False)
    y = db.Column(db.Float, nullable=False)
    width = db.Column(db.Float, nullable=False)
    height = db.Column(db.Float, nullable=False)
    label = db.Column(db.String(50), nullable=False)
    text = db.Column(db.Text, nullable=True)
    language = db.Column(db.String(10), nullable=True)
    confidence = db.Column(db.Float, nullable=True)
    flags = db.Column(db.JSON, nullable=True) # List of flags strings
    ocr_data = db.Column(db.JSON, nullable=True) # JSON store for multiple language results: {'en': '...', 'vi': '...'}

    def to_dict(self):
        return {
            'id': self.id,
            'x': self.x,
            'y': self.y,
            'width': self.width,
            'height': self.height,
            'label': self.label,
            'text': self.text,
            'language': self.language,
            'confidence': self.confidence,
            'flags': self.flags or [],
            'ocr_data': self.ocr_data or {}
        }
