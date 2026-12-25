# Database Schema & Migrations

Primary database: **NeonDB (PostgreSQL over TLS)** using SQLAlchemy 2.x and Alembic.

All timestamps are stored as `TIMESTAMPTZ` in UTC. Primary keys use `UUID`. Semi-structured fields (`objectives`, `education`, `skills`, `experience`, `achievements`, `social_links`, `public_fields`) use `JSONB` on PostgreSQL.

## Core Tables

| Table | Purpose | Key Constraints |
| --- | --- | --- |
| `admins` | Single owner/admin identity | Unique `username`, `email`; `must_change_credentials` flag |
| `categories` | Content subject taxonomy | Unique `slug` |
| `courses` | Top-level courses | Unique `slug`, FK `category_id` (`ON DELETE RESTRICT`), status/difficulty checks |
| `chapters` | Ordered sections within a course | Unique `(course_id, slug)`, FK `course_id` (`ON DELETE CASCADE`) |
| `lessons` | YouTube-embedded video lessons | Unique `slug`, FK `chapter_id` (`ON DELETE CASCADE`), `objectives` JSONB |
| `materials` | PDF metadata & R2 object keys | Unique `file_key`, optional FKs to course/chapter/lesson/category |
| `portfolio` | Owner profile & site settings | Visibility toggles in `public_fields` JSONB |
| `contact_messages` | Public contact form inbox | Indexed `(is_read, created_at)` |
| `revoked_tokens` | Revoked JWT JTIs for logout/rotation | PK `jti`, indexed `expires_at` |
| `storage_cleanup_tasks` | Retry queue for orphaned R2 objects | Indexed `object_key` |

## Migrations

```powershell
cd backend
alembic upgrade head
alembic revision --autogenerate -m "describe change"
```

Never run destructive migrations automatically in production without reviewing the generated migration script and verifying against a staging NeonDB branch first.
