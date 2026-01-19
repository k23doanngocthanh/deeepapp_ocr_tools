from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager
from flask_cors import CORS
import os

db = SQLAlchemy()
jwt = JWTManager()

def create_app():
    app = Flask(__name__)
    
    # Configuration
    app.config['SECRET_KEY'] = 'dev-secret-key-change-this'
    app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get('DATABASE_URL', 'mysql+pymysql://ocr_user:ocr_password@localhost/ocr_studio')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['JWT_SECRET_KEY'] = 'jwt-secret-key-change-this'
    from datetime import timedelta
    app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(days=1)
    app.config['UPLOAD_FOLDER'] = os.path.join(app.root_path, '..', 'uploads')
    
    if not os.path.exists(app.config['UPLOAD_FOLDER']):
        os.makedirs(app.config['UPLOAD_FOLDER'])

    # Initialize extensions
    CORS(app, resources={r"/api/*": {"origins": "*", "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"]}})
    db.init_app(app)
    jwt.init_app(app)

    # Register Blueprints
    from .routes.auth import auth_bp
    from .routes.projects import projects_bp
    from .routes.ocr import ocr_bp
    from .routes.finetune import finetune_bp
    from .routes.layout import layout_bp
    
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(projects_bp, url_prefix='/api/projects')
    app.register_blueprint(ocr_bp, url_prefix='/api/ocr')
    app.register_blueprint(finetune_bp, url_prefix='/api/finetune')
    app.register_blueprint(layout_bp, url_prefix='/api/layout')
    
    
    # Swagger (Auto-generated)
    try:
        from flasgger import Swagger
        # Basic config
        swagger_config = {
            "headers": [],
            "specs": [
                {
                    "endpoint": 'apispec',
                    "route": '/api/docs/apispec.json',
                    "rule_filter": lambda rule: True,
                    "model_filter": lambda tag: True,
                }
            ],
            "static_url_path": "/flasgger_static",
            "swagger_ui": True,
            "specs_route": "/api/docs"
        }
        
        swagger = Swagger(app, config=swagger_config)
        print("Swagger initialized at /api/docs")
    except ImportError:
        print("Flasgger not installed. Install it with: pip install flasgger")

    with app.app_context():
        db.create_all()
        
        # Seed default users if not exist
        from app.models import User
        import hashlib
        import uuid
        
        def simple_hash(p):
            return hashlib.sha256(p.encode()).hexdigest()
            
        if not User.query.filter_by(email="admin@ocrstudio.com").first():
            admin = User(
                id=str(uuid.uuid4()),
                email="admin@ocrstudio.com",
                password_hash=simple_hash("admin123"),
                name="Admin User"
            )
            db.session.add(admin)
            
        if not User.query.filter_by(email="demo@ocrstudio.com").first():
            demo = User(
                id=str(uuid.uuid4()),
                email="demo@ocrstudio.com",
                password_hash=simple_hash("demo123"),
                name="Demo User"
            )
            db.session.add(demo)
            
        db.session.commit()

    from flask import send_from_directory
    @app.route('/uploads/<path:filename>')
    def uploaded_file(filename):
        return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

    # Create tables
    with app.app_context():
        # db.drop_all() # Uncomment to reset DB
        db.create_all()

    return app
