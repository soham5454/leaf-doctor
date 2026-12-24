# Leaf Doctor

Leaf Doctor helps farmers check plant leaves for disease. Upload a leaf photo to identify the plant and likely disease (or healthy state), with a confidence score and treatment and prevention steps. If the app is not sure, it advises consulting an expert.

## Structure
- `backend/`: FastAPI server with `POST /predict` and `GET /health`
- `frontend/`: React + Vite + Tailwind web app

## Run the backend
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then add your GEMINI_API_KEY inside .env
uvicorn app.main:app --reload
```
Open http://127.0.0.1:8000/docs to test.

## Run the frontend
```bash
cd frontend
npm install
cp .env.example .env   # VITE_USE_MOCK=true runs without the backend
npm run dev
```
Open http://localhost:5173.

## Build the frontend
```bash
npm run build
```

## Demo mode
The backend returns a sample Tomato Early Blight result (with `demo: true`) only when `USE_MOCK=true` is explicitly set in `backend/.env`. When `demo` is `true`, the frontend shows a "Demo result - not a real diagnosis" badge.

If `USE_MOCK` is not `"true"` and `GEMINI_API_KEY` is missing or the Gemini API call fails, the backend returns HTTP `503` instead of a sample result, and the frontend displays a service-unavailable message. For frontend-only testing without running the backend, set `VITE_USE_MOCK=true` in `frontend/.env`.

## Note
The diagnosis uses the Gemini API. Never commit `.env` or API keys.
