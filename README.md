# Gift of Nature

A full-stack portfolio and publishing platform featuring structured **Publications**, **Sections**, and **Stories** (with optional embedded YouTube videos and rich study notes), built with React and FastAPI.

## Technology Stack

- **Frontend:** React 19 + Vite + Tailwind CSS v4 + React Router + TanStack Query + Axios
- **Backend:** Python + FastAPI + Uvicorn + SQLAlchemy 2.x + Alembic + Pydantic v2
- **Database:** NeonDB (hosted PostgreSQL over TLS)
- **Object Storage:** Cloudflare R2 (private S3-compatible bucket with server-side presigned URLs)
- **Video Hosting:** Embedded YouTube player (`youtube-nocookie.com/embed/{id}`; only validated video IDs are stored)
- **Auth:** Single administrator account with Argon2id password hashing, HttpOnly JWT access/refresh cookies, token revocation, and CSRF double-submit protection

## Project Structure

```text
├── frontend/               # React + Vite + Tailwind CSS client
├── backend/                # FastAPI modular monolith + Alembic + Pytest
├── docs/                   # SRS, API, Database, and Deployment docs
├── .gitignore
└── README.md
```

## Local Setup

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` with your NeonDB `DATABASE_URL`, a long random `SECRET_KEY`, and your Cloudflare R2 credentials (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

Run database migrations:

```powershell
alembic upgrade head
```

Provision the single administrator account (password is prompted securely, never hard-coded):

```powershell
python -m app.scripts.create_admin --username owner --email owner@example.com
```

Start the FastAPI server:

```powershell
uvicorn app.main:app --reload --port 8000
```

OpenAPI interactive docs are available at `http://localhost:8000/docs`.

### 2. Frontend Setup

```powershell
cd frontend
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

Visit `http://localhost:5173` for the public website and `http://localhost:5173/admin/login` for the admin dashboard.

## Environment Variables

- **Backend (`backend/.env`):** Copy from [backend/.env.example](backend/.env.example) — requires `DATABASE_URL` and `SECRET_KEY`, plus optional `FRONTEND_URL`, `CORS_ORIGINS`, Cloudflare R2 settings (for PDF storage), and SMTP settings (for contact email notifications).
- **Frontend (`frontend/.env`):** Copy from [frontend/.env.example](frontend/.env.example) — requires `VITE_API_BASE_URL` (e.g. `http://localhost:8000/api/v1`).

Never commit real `.env` files or secret credentials to version control.

## Running Automated Tests

Backend tests run completely isolated (in-memory SQLite + fake R2 storage) without touching NeonDB or R2:

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

Frontend production build check:

```powershell
cd frontend
npm.cmd run build
```

## Documentation

- [SRS Specification](docs/SRS.pdf)
- [API Overview](docs/API.md)
- [Database Schema & Migrations](docs/DATABASE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
