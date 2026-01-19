@echo off
echo Starting OCR Studio via Docker...
docker-compose up --build -d
echo.
echo Application started!
echo Frontend: http://localhost:3000
echo Backend: http://localhost:5000
echo.
pause
