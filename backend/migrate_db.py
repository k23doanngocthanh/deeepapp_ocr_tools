from app import create_app, db
from sqlalchemy import text

app = create_app()

with app.app_context():
    try:
        # Check if column exists
        with db.engine.connect() as conn:
            result = conn.execute(text("SHOW COLUMNS FROM bboxes LIKE 'ocr_data'"))
            if result.fetchone():
                print("Column 'ocr_data' already exists.")
            else:
                print("Adding 'ocr_data' column...")
                conn.execute(text("ALTER TABLE bboxes ADD COLUMN ocr_data JSON"))
                conn.commit()
                print("Column added successfully.")
    except Exception as e:
        print(f"Migration failed: {e}")
