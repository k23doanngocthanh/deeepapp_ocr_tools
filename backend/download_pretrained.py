import os
import requests
import tarfile
from pathlib import Path
import shutil

# PP-OCRv4 Rec Model (English) matches SVTR_LCNet + PPLCNetV3 architecture
URL = "https://paddleocr.bj.bcebos.com/PP-OCRv4/english/en_PP-OCRv4_rec_train.tar"
DEST_DIR = Path("pretrained_models")

def download_and_extract():
    DEST_DIR.mkdir(exist_ok=True)
    tar_path = DEST_DIR / "en_PP-OCRv4_rec_train.tar"
    
    if not tar_path.exists():
        print(f"Downloading {URL}...")
        try:
            response = requests.get(URL, stream=True)
            response.raise_for_status()
            with open(tar_path, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    f.write(chunk)
            print("Download complete.")
        except Exception as e:
            print(f"Download failed: {e}")
            return

    print("Extracting...")
    try:
        with tarfile.open(tar_path) as tar:
            tar.extractall(path=DEST_DIR)
        print("Extraction complete.")
    except Exception as e:
        print(f"Extraction failed: {e}")
        return

    # Normalize path
    # Tar usually extracts into a folder named 'en_PP-OCRv4_rec_train'
    extracted_folder = DEST_DIR / "en_PP-OCRv4_rec_train"
    if extracted_folder.exists():
        print(f"Model extracted to: {extracted_folder.absolute()}")
        # Check for params file
        params = list(extracted_folder.glob("*.pdparams"))
        if params:
            print(f"Found params: {params[0].name}")
    else:
        print("Warning: Extracted folder not found directly.")

if __name__ == "__main__":
    download_and_extract()
