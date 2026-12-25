# API Reference Summary (`/api/v1`)

All endpoints return a consistent JSON envelope:

- **Success:** `{ "success": true, "data": ..., "meta": { ... } }` (`meta` included on paginated lists)
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

Interactive OpenAPI/Swagger documentation is auto-generated at `/docs`.

## Operations

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness check |
| GET | `/ready` | Public | Database readiness check |

## Authentication

Cookie-based JWT authentication uses `HttpOnly` access and refresh cookies plus a readable `csrf_token` cookie verified via the `X-CSRF-Token` header on all unsafe (`POST`/`PUT`/`PATCH`/`DELETE`) cookie-authenticated requests. Bearer tokens are also accepted in `Authorization: Bearer <token>`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Public (rate-limited) | Authenticate admin |
| POST | `/api/v1/auth/logout` | Admin / Cookie | Revoke tokens & clear cookies |
| POST | `/api/v1/auth/refresh` | Refresh cookie | Rotate access & refresh tokens |
| GET | `/api/v1/auth/me` | Admin | Current admin profile |
| PUT | `/api/v1/auth/credentials` | Admin (rate-limited) | Update admin username, email, and/or password (requires `current_password`; rotates tokens) |

## Public Content Endpoints (published only)

- `GET /api/v1/portfolio`
- `GET /api/v1/portfolio/image`
- `GET /api/v1/categories`
- `GET /api/v1/categories/{slug}`
- `GET /api/v1/courses?page=1&limit=12&search=&category=&difficulty=&featured=`
- `GET /api/v1/courses/{slug}`
- `GET /api/v1/courses/{course_id}/chapters`
- `GET /api/v1/chapters/{chapter_id}/lessons`
- `GET /api/v1/lessons?page=1&limit=12&search=&course=`
- `GET /api/v1/lessons/{slug}` (includes course outline, materials, previous/next navigation)
- `GET /api/v1/materials?page=1&limit=12&search=&category=&course=`
- `GET /api/v1/materials/{material_id}`
- `GET /api/v1/materials/{material_id}/download?mode=attachment|inline&redirect=false`
- `POST /api/v1/contact` (rate-limited, honeypot spam protection)

## Admin Endpoints (Admin auth required)

- Dashboard: `GET /dashboard/stats`, `GET /dashboard/recent-content`, `GET /dashboard/recent-messages`
- Portfolio: `GET /portfolio/admin`, `PUT /portfolio`, `POST /portfolio/image`, `DELETE /portfolio/image`
- Categories: `GET /categories/admin/all`, `POST /categories`, `PUT /categories/{id}`, `DELETE /categories/{id}?reassign_to_id=`
- Courses: `GET /courses/admin/all`, `GET /courses/admin/{id}`, `POST /courses`, `PUT /courses/{id}`, `POST /courses/{id}/thumbnail`, `DELETE /courses/{id}`
- Chapters: `GET /courses/{course_id}/chapters/admin`, `POST /courses/{course_id}/chapters`, `PUT /courses/{course_id}/chapters/reorder`, `PUT /chapters/{id}`, `DELETE /chapters/{id}`
- Lessons: `GET /lessons/admin/all`, `POST /chapters/{chapter_id}/lessons`, `PUT /lessons/{id}`, `POST /lessons/{id}/thumbnail`, `DELETE /lessons/{id}`
- Materials: `GET /materials/admin/all`, `POST /materials/upload`, `PUT /materials/{id}`, `DELETE /materials/{id}`
- Messages: `GET /contact/messages`, `PATCH /contact/messages/{id}`, `DELETE /contact/messages/{id}`
