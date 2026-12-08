# Backend & Deployment Documentation — Enchanted Flower Garden

## Backend (`backend/server.js`)

The backend is a zero-dependency Node.js HTTP server (`type: "module"`) designed for both local development and production hosting on Render.

### Configuration
| Environment Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4173` | Listening port (automatically injected by Render in production) |
| `HOST` | `0.0.0.0` | Network interface bound by `server.listen` (`0.0.0.0` required for cloud hosts) |

### Endpoints
| Method & Path | Response | Purpose |
| --- | --- | --- |
| `GET /api/health` or `GET /healthz` | `200` JSON `{ status: "ok", service: "flower-garden-ar", uptimeSeconds, timestamp }` | Render health check probe |
| `GET /api/info` | `200` JSON `{ name, version, frontend, backend }` | Basic service metadata |
| `GET` / `HEAD /*` | `200` / `404` / `403` | Serves static files from `frontend/` with MIME types, `X-Content-Type-Options: nosniff`, image caching (`max-age=3600`), and SPA `index.html` fallback for extensionless paths |

### Lifecycle & Security
- Rejects non-`GET`/`HEAD` requests on static paths with `405 Method Not Allowed`.
- Blocks directory traversal outside `frontend/` with `403 Forbidden`.
- Handles `SIGTERM` and `SIGINT` with `server.close()` for clean container shutdowns.

### Run Locally
```bash
npm start
```
The server listens on `http://0.0.0.0:4173` (open `http://localhost:4173` in Chrome or Edge).

---

## Deploying to GitHub & Render

### 1. Push Code to GitHub
1. Create an empty repository on GitHub (https://github.com/new) without a README or `.gitignore` (both already exist in the project).
2. From `C:\Users\SK\.gemini\antigravity\scratch\flower-garden-ar`, run:
   ```powershell
   git init
   git branch -M main
   git add .
   git commit -m "Initial commit: Enchanted Flower Garden"
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

### 2. Deploy on Render

#### Option A — Blueprint (`render.yaml`)
The root `render.yaml` file pre-configures the service:
- `type: web`
- `runtime: node`
- `startCommand: npm start`
- `healthCheckPath: /api/health`

Steps:
1. Open the Render Dashboard → **New +** → **Blueprint**.
2. Connect your GitHub repository and confirm the service from `render.yaml`.
3. Wait for the build and `/api/health` check to turn green, then open your `https://<service-name>.onrender.com` URL.

#### Option B — Manual Web Service
1. Open the Render Dashboard → **New +** → **Web Service**.
2. Connect your GitHub repository and configure:
   - **Runtime**: `Node`
   - **Build Command**: *(leave blank — zero npm dependencies required)*
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Deploy the service.

### Notes for Live Camera on Render
- Browsers require **HTTPS** (or `localhost`) for `navigator.mediaDevices.getUserMedia`. Render provides HTTPS automatically on all `.onrender.com` domains.
- MediaPipe `.mjs`, `.wasm`, and `.tflite`/`.task` model files are fetched directly by the user's browser from `cdn.jsdelivr.net` and `storage.googleapis.com`.
