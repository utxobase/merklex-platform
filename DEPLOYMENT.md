# Deployment & Local Development Guide

Merklex separates the web charting frontend (`frontend/`), the Node.js + PostgreSQL API (`backend/`), and the core Vela charting library (`src/`, `packages/vela-ui/`).

## Local Development

1. Install workspace dependencies:
   ```bash
   npm install
   ```
2. Copy environment templates and fill in your credentials when ready:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
3. Run PostgreSQL migrations once `DATABASE_URL` is set:
   ```bash
   npm run migrate -w @merklex/backend
   ```
   _(The backend also initializes missing tables automatically on the first authenticated request.)_
4. Run backend and frontend together in separate terminals:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   - Frontend: `http://localhost:5173` (proxies `/api/*` to `http://localhost:4000`)
   - Backend health check: `http://localhost:4000/api/health`

## Firebase Setup (When Ready)

1. Create or open a Firebase project and enable **Authentication → Sign-in method** for **Email/Password** and **Google**.
2. Register a Web app in Firebase Project Settings and set these frontend environment variables:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. Generate a Firebase Admin private key (Service Account) and set these backend environment variables:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`
   _(Or provide `FIREBASE_SERVICE_ACCOUNT_JSON` on a single line.)_

## Deploying to Vercel

### Option A: Single Vercel Project (Recommended)

Deploy the repository root directly using `vercel.json`:
- Build command: `npm run vercel-build`
- Output directory: `frontend/dist`
- API route `/api/*` is served automatically by `api/index.ts`.
- Add both the `VITE_FIREBASE_*` variables, `DATABASE_URL` (e.g. Neon, Supabase, or Vercel Postgres), and the `FIREBASE_*` Admin variables in **Vercel Project Settings → Environment Variables**.

### Option B: Separate Frontend & Backend Vercel Projects

- **Backend project**: set **Root Directory** to `backend` (uses `backend/vercel.json` + `backend/api/index.ts`). Configure `DATABASE_URL`, `CORS_ORIGIN`, and `FIREBASE_*` env vars.
- **Frontend project**: set **Root Directory** to `frontend` (uses `frontend/vercel.json`). Set `VITE_API_BASE_URL` to your deployed backend URL plus the `VITE_FIREBASE_*` env vars.
