# CivicTrack Deployment Guide (Render + Vercel)

This guide explains how to deploy the Django REST backend on **Render** (with PostgreSQL) and the React + Vite frontend on **Vercel**.

---

## 1. Deploy Backend & PostgreSQL on Render

1. Push this repository to GitHub/GitLab.
2. In the [Render Dashboard](https://dashboard.render.com/), choose **New > Blueprint** (to use [`render.yaml`](render.yaml)) or create a **PostgreSQL** database + **Web Service** manually:
   - **Root Directory**: `backend`
   - **Build Command**: `bash build.sh`
   - **Start Command**: `gunicorn config.wsgi:application`
3. Set the following Environment Variables on the Render Web Service:
   - `SECRET_KEY`: generate a secure random string
   - `DEBUG`: `False`
   - `ALLOWED_HOSTS`: `.onrender.com` (plus any custom domain)
   - `DATABASE_URL`: Internal Database URL from your Render PostgreSQL instance
   - `CORS_ALLOWED_ORIGINS`: your production Vercel URL (for example `https://civictrack.vercel.app`)
   - `CORS_ALLOW_VERCEL_PREVIEWS`: `True` (optional, allows `*.vercel.app` preview deployments)
   - `CSRF_TRUSTED_ORIGINS`: `https://civictrack.vercel.app,https://your-backend.onrender.com`
   - `OFFICER_INVITE_CODE`: a private secret code allowing authorized staff to register as Officers on `/register`
4. Wait for the first deploy to finish and verify `https://your-backend.onrender.com/health/` returns `{"status": "ok", "service": "CivicTrack API"}` and `https://your-backend.onrender.com/api/issues/` returns `200 OK`.
5. (Optional) Seed the 54 sample issues + demo accounts (`Ananya` / `Vikram`, password `secret123`) or create a superuser from the Render Shell:
   ```bash
   python manage.py seed_issues --with-history
   python manage.py createsuperuser
   ```
   You can then open `/admin/` to manage users, set `role` to `officer`, and assign a `department`.

---

## 2. Deploy React Frontend on Vercel

1. In the [Vercel Dashboard](https://vercel.com/), import the same repository.
2. Configure the project settings:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variable:
   - `VITE_API_BASE_URL`: `https://your-backend.onrender.com/api/`
4. Deploy. [`frontend/vercel.json`](frontend/vercel.json) handles SPA client routing rewrites for `/dashboard`, `/officer`, `/issues/:id`, etc.

---

## 3. Connect Vercel Frontend to Render Backend

1. Copy your deployed Vercel URL (e.g. `https://civictrack-app.vercel.app`).
2. Update `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` on Render to include that exact origin (no trailing slash), then trigger a quick redeploy/restart on Render.

---

## 4. Verify the Live Application

1. Open your Vercel URL on both desktop and mobile viewports.
2. Register a resident account, log in, and confirm JWT tokens persist across page refresh.
3. Report an issue, edit it, post a timeline comment, upvote, and withdraw a pending report.
4. Log in with an officer account (`Vikram` / `secret123` if seeded), open **Officer Dashboard** (`/officer`) and **Triage Queue** (`/officer/queue`), verify an issue with priority & department, move it to **In Progress**, and move it to **Resolved**.
5. Confirm that navigating to `/officer` as a resident shows Access Restricted and that `/api/issues/officer/queue/` returns `403 Forbidden`.
