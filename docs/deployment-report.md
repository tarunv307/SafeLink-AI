# SafeLink AI — Deployment Guide & Status Report

## 1. Current Deployment Status

- **Configuration Ready:** `vercel.json`, `render.yaml`, `backend/requirements.txt`, `dashboard/package.json`, `database.rules.json`, and `.env.example` are created and verified.
- **Live Cloud Deployment:** **Pending User Credentials / CLI Sign-In.** Neither Vercel, Render, nor Firebase credentials are configured in this workspace, so no live production URLs are claimed yet.

## 2. Free-Tier Architecture & Usage Notes

| Layer | Host | Free-Tier Limits / Notes |
|---|---|---|
| Frontend | **Vercel** (`vercel.json`) | Hobby tier: generous bandwidth & SPA static hosting; sleeps are zero (CDN-served). |
| Backend | **Render** (`render.yaml`) | Free web service spins down after 15 min of inactivity (~30–50s cold start on first request). |
| Database | **Firebase Realtime Database** (`database.rules.json`) | Spark free tier: 1 GB storage, 10 GB/month bandwidth, 100 concurrent connections. |

## 3. Step-by-Step Production Setup

### Step A: Firebase Realtime Database
1. Create a Firebase project and enable **Realtime Database**.
2. Deploy `database.rules.json` in the Firebase Console (or `firebase deploy --only database`).
3. Generate a **Service Account Private Key** (`Project Settings -> Service Accounts`) for the FastAPI backend. **Never** commit it or expose it to `dashboard/`.

### Step B: Render Backend (`render.yaml`)
1. Connect this Git repository in Render and create a Blueprint / Web Service from `render.yaml`.
2. Set secret environment variables in Render:
   - `SAFELINK_STORAGE_MODE=firebase`
   - `FIREBASE_DATABASE_URL=https://<your-project>-default-rtdb.firebaseio.com`
   - `FIREBASE_SERVICE_ACCOUNT_JSON=<contents of service account JSON>`
   - `SAFELINK_DEVICE_API_KEY=<strong random secret>`
   - `SAFELINK_OPERATOR_API_KEY=<strong random secret>`
   - `SAFELINK_CORS_ORIGINS=https://<your-vercel-app>.vercel.app`
3. Verify `GET https://<your-backend>.onrender.com/api/v1/health` returns `firebase_connected: true`.

### Step C: Vercel Frontend (`vercel.json`)
1. Import the repository in Vercel (root directory `.` with `vercel.json`).
2. Set environment variable:
   - `VITE_API_BASE_URL=https://<your-backend>.onrender.com`
3. Deploy and verify `/`, `/dashboard`, `/map`, `/hardware`, `/events`, `/network`, `/docs`.
