# Deployment Guide

## Architecture

- **Frontend:** Vercel (React + Vite static build from `frontend/`)
- **Backend:** Python ASGI host (Render, Railway, Fly.io, etc.) running `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Database:** NeonDB PostgreSQL (`sslmode=require`)
- **Object Storage:** Cloudflare R2 (private bucket accessed via S3-compatible server-side keys)
- **Video:** YouTube embedded player (`youtube-nocookie.com`)

## Production Checklist

1. **NeonDB:** Create a production project/branch and copy its pooled/TLS connection string (`postgresql+psycopg://USER:PASSWORD@HOST/DB?sslmode=require`). Enable backups/point-in-time restore.
2. **Cloudflare R2:** Create a private bucket and an API token with least-privilege Object Read & Write permissions scoped to that bucket.
3. **Backend Environment Variables:** Configure all variables from `backend/.env.example`:
   - `APP_ENV=production`
   - `DEBUG=false`
   - `COOKIE_SECURE=true`
   - `COOKIE_SAMESITE=none` (only if frontend and backend are on different domains; use `lax` if sharing the same root domain)
   - `SECRET_KEY` (strong random 48+ byte secret)
   - `CORS_ORIGINS=https://your-frontend-domain.com`
   - `R2_*` and `DATABASE_URL`
4. **Deploy Backend & Verify:** Check `GET /health` and `GET /ready`.
5. **Run Migrations:** Execute `alembic upgrade head` against production NeonDB.
6. **Provision Admin:** Execute `python -m app.scripts.create_admin --username owner --email you@domain.com`.
7. **Deploy Frontend (Vercel):**
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Env Var: `VITE_API_BASE_URL=https://api.your-domain.com/api/v1`
   - Add a `vercel.json` rewrite rule if needed so SPA routes fall back to `/index.html`.
8. **Smoke Test Acceptance Scenarios (AT-001 to AT-010):** Log in, create & publish a course/chapter/YouTube lesson, upload & download a PDF, verify drafts return 404 publicly, submit a contact form message, and test mobile responsiveness.
