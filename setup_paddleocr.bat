@echo off
echo ========================================
echo PaddleOCR Training Setup for Windows
echo ========================================
echo.

cd /d %~dp0backend

echo [1/4] Checking PaddleOCR repository...
if exist "PaddleOCR" (
    echo PaddleOCR already exists, skipping clone...
) else (
    echo Cloning PaddleOCR repository...
    git clone https://github.com/PaddlePaddle/PaddleOCR.git
    if errorlevel 1 (
        echo ERROR: Failed to clone PaddleOCR
        pause
        exit /b 1
    )
)

echo.
echo [2/4] Installing PaddlePaddle...
pip install paddlepaddle-gpu==2.6.0 -i https://pypi.tuna.tsinghua.edu.cn/simple
if errorlevel 1 (
    echo GPU version failed, trying CPU version...
    pip install paddlepaddle==2.6.0 -i https://pypi.tuna.tsinghua.edu.cn/simple
)

echo.
echo [3/4] Installing dependencies...
pip install pyyaml psutil

echo.
echo [4/4] Installing PaddleOCR requirements...
cd PaddleOCR
pip install -r requirements.txt
cd ..

echo.
echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Training directory will be created at:
echo %~dp0backend\training_jobs
echo.
pause
