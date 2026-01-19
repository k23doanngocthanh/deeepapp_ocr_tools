# OCR Studio Setup Guide

## Prerequisites
- Docker Desktop (must be running)
- Python 3.10+
- Node.js & npm (or Bun)

## 1. Start Database
Open a terminal in `backend` folder and run:
```bash
cd backend
docker-compose up -d
```
*Verify that Docker Desktop is running before this step.*

## 2. Setup Backend
Open a terminal in `backend` folder:
```bash
# Install dependencies
pip install -r requirements.txt

# Run the server
python run.py
```
The backend will run on `http://localhost:5000`.

## 3. Setup Frontend
Open a terminal in `frontend` folder:
```bash
# Install dependencies
npm install
# OR
bun install

# Run the dev server
npm run dev
# OR
bun dev
```
The frontend will run on `http://localhost:5173`.

## 4. Usage
1. Open `http://localhost:5173`.
2. Register a new account.
3. You will be redirected to the dashboard.
4. Upload images (they will be saved to backend `uploads` and database).
5. Draw bounding boxes and annotate (data is synced to mysql).
