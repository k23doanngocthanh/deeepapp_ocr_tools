"""
Minimal PaddleOCR Training Package
Extract only essential files for fine-tuning from full PaddleOCR repo
"""
import os
import shutil
from pathlib import Path

# Source: Full PaddleOCR repo
SOURCE_REPO = Path(r"C:\workspace\Tools\PaddleOCR")

# Destination: Minimal training package
DEST_DIR = Path(r"C:\workspace\Tools\backend\paddle_training")

# Essential files and directories for training
ESSENTIAL_ITEMS = [
    # Core training scripts
    "tools/train.py",
    "tools/eval.py",
    "tools/export_model.py",
    "tools/infer_rec.py",
    "tools/program.py",
    "tools/infer",  # Required by copy_paste.py
    
    # Core modules
    "ppocr/__init__.py",
    "ppocr/data",
    "ppocr/losses",
    "ppocr/metrics",
    "ppocr/modeling",
    "ppocr/optimizer",
    "ppocr/postprocess",
    "ppocr/utils",
    
    # Config files
    "configs/rec",
    
    # Requirements
    "requirements.txt",
]

def copy_essential_files():
    """Copy only essential files for training"""
    
    if not SOURCE_REPO.exists():
        print(f"❌ Source PaddleOCR not found at: {SOURCE_REPO}")
        print("Please clone it first:")
        print(f"  git clone https://github.com/PaddlePaddle/PaddleOCR.git {SOURCE_REPO}")
        return False
    
    print(f"📦 Creating minimal training package...")
    print(f"   Source: {SOURCE_REPO}")
    print(f"   Dest:   {DEST_DIR}")
    print()
    
    # Create destination
    DEST_DIR.mkdir(parents=True, exist_ok=True)
    
    copied_count = 0
    skipped_count = 0
    
    for item in ESSENTIAL_ITEMS:
        src = SOURCE_REPO / item
        dest = DEST_DIR / item
        
        if not src.exists():
            print(f"⚠️  Skip (not found): {item}")
            skipped_count += 1
            continue
        
        # Create parent directory
        dest.parent.mkdir(parents=True, exist_ok=True)
        
        if src.is_file():
            shutil.copy2(src, dest)
            print(f"✅ Copied file: {item}")
            copied_count += 1
        elif src.is_dir():
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(src, dest)
            print(f"✅ Copied dir:  {item}")
            copied_count += 1
    
    # Create __init__.py files for Python packages
    for root, dirs, files in os.walk(DEST_DIR):
        if '__pycache__' in root:
            continue
        init_file = Path(root) / '__init__.py'
        if not init_file.exists() and any(f.endswith('.py') for f in files):
            init_file.touch()
    
    print()
    print(f"✅ Done! Copied {copied_count} items, skipped {skipped_count}")
    print(f"📁 Package size: {get_dir_size(DEST_DIR):.1f} MB")
    print()
    print("Next steps:")
    print("1. Update paddle_trainer.py to use DEST_DIR instead of PaddleOCR")
    print("2. Install dependencies: pip install -r paddle_training/requirements.txt")
    
    return True

def get_dir_size(path):
    """Get directory size in MB"""
    total = 0
    for root, dirs, files in os.walk(path):
        for f in files:
            fp = os.path.join(root, f)
            if os.path.exists(fp):
                total += os.path.getsize(fp)
    return total / (1024 * 1024)

if __name__ == "__main__":
    print("=" * 60)
    print("PaddleOCR Minimal Training Package Extractor")
    print("=" * 60)
    print()
    
    success = copy_essential_files()
    
    if success:
        print()
        print("🎉 Minimal package created successfully!")
        print(f"   Location: {DEST_DIR}")
        print()
        print("You can now delete the full PaddleOCR repo if needed.")
    else:
        print()
        print("❌ Failed to create package. Please check the source path.")
