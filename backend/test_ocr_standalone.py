import os
# Fix OpenMP conflict
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

from PIL import Image, ImageDraw, ImageFont

# Monkey patch for Pillow 10+
if not hasattr(Image, 'ANTIALIAS'):
    Image.ANTIALIAS = Image.Resampling.LANCZOS

from vietocr.tool.predictor import Predictor
from vietocr.tool.config import Cfg

print("Initializing VietOCR...")
try:
    config = Cfg.load_config_from_name('vgg_transformer')
    config['device'] = 'cpu'
    detector = Predictor(config)
    print("VietOCR initialized.")
except Exception as e:
    print(f"VietOCR init failed: {e}")
    exit(1)

# Create test image
img = Image.new('RGB', (200, 50), color = (255, 255, 255))
d = ImageDraw.Draw(img)
try:
    # Try to use a default font, usually arial
    font = ImageFont.truetype("arial.ttf", 24)
except:
    font = ImageFont.load_default()

d.text((10,10), "Xin chào Việt Nam", fill=(0,0,0), font=font)
img.save('test_viet.jpg')

print("Running VietOCR on synthetic image...")
try:
    res = detector.predict(img)
    print(f"Result: '{res}'")
except Exception as e:
    print(f"Prediction failed: {e}")

