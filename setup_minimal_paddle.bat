@echo off
echo ========================================
echo PaddleOCR Minimal Training Setup
echo ========================================
echo.

cd /d %~dp0

echo Step 1: Clone full PaddleOCR (temporary)
if exist "PaddleOCR" (
    echo PaddleOCR already exists, skipping clone...
) else (
    echo Cloning PaddleOCR...
    git clone https://github.com/PaddlePaddle/PaddleOCR.git
    if errorlevel 1 (
        echo ERROR: Failed to clone
        pause
        exit /b 1
    )
)

echo.
echo Step 2: Extract minimal training package
cd backend
python extract_paddle_minimal.py
if errorlevel 1 (
    echo ERROR: Failed to extract
    pause
    exit /b 1
)

echo.
echo Step 3: Install PaddlePaddle
pip install paddlepaddle-gpu==2.6.0 -i https://pypi.tuna.tsinghua.edu.cn/simple
if errorlevel 1 (
    echo GPU version failed, trying CPU...
    pip install paddlepaddle==2.6.0 -i https://pypi.tuna.tsinghua.edu.cn/simple
)

echo.
echo Step 4: Install dependencies
pip install pyyaml psutil

echo.
echo Step 5: Install PaddleOCR requirements
cd paddle_training
pip install -r requirements.txt
cd ..

echo.
echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Minimal package created at:
echo %~dp0backend\paddle_training
echo.
echo You can now DELETE the full PaddleOCR folder to save space:
echo   rmdir /s /q %~dp0PaddleOCR
echo.
pause
