# FaceType frontend

React and Vite frontend for the existing FastAPI FaceType backend.

## Local setup

Run these commands from PowerShell:

```powershell
Set-Location D:\Projects\Facetype-1\frontend
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Start the existing FastAPI service separately. By default, Vite forwards browser requests under `/api` to `http://127.0.0.1:8000` and removes that prefix before forwarding. Set `VITE_API_TARGET` in `.env` if the backend listens elsewhere.

The production frontend uses `/api` by default. Serve it behind a same-origin reverse proxy that forwards `/api` to FastAPI, or set `VITE_API_BASE_URL` to the API origin and configure the backend `CORS_ORIGINS` environment variable with the frontend origin. CORS uses an explicit origin list and bearer-token requests do not use cookies.

## Camera and gesture input

Camera access requires localhost or HTTPS. Face landmarks are calculated in the browser using the bundled MediaPipe model and WASM runtime. The frontend sends the backend the numeric calibration or gesture metrics defined by its existing schemas; it does not upload camera frames.

The current backend keeps pending calibration samples and live gesture smoother state in process memory. Run a single API worker for this integration. Restarting the backend loses pending sample counts; multi-worker deployment needs shared or database-backed state.

## Build

```powershell
npm.cmd run build
npm.cmd run preview
```

`npm install` copies the MediaPipe WASM runtime into `public/wasm`. The existing FaceType model is stored in `public/models/face_landmarker.task`.
