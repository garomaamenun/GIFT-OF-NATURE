"""Shared FastAPI dependencies for authentication, CSRF, and pagination."""

import math
import uuid

from fastapi import Depends, Query, Request, status
import jwt
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import decode_token, verify_csrf_token
from app.db.session import get_db
from app.models.entities import Admin, RevokedToken
from app.schemas.schemas import PaginationMeta


def extract_access_token(request: Request) -> tuple[str | None, bool]:
    """Return (token, used_cookie). Checks Authorization header first, then HttpOnly cookie."""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return auth_header.split(" ", 1)[1].strip(), False

    settings = get_settings()
    cookie_token = request.cookies.get(settings.access_cookie_name)
    if cookie_token:
        return cookie_token, True
    return None, False


def is_token_revoked(db: Session, jti: str) -> bool:
    return db.get(RevokedToken, jti) is not None


def get_authenticated_admin(
    request: Request,
    db: Session = Depends(get_db),
) -> Admin:
    settings = get_settings()
    token, used_cookie = extract_access_token(request)
    if not token:
        raise AppError(
            "Authentication required.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
        )

    # Enforce CSRF protection for state-changing requests authenticated via cookies
    if used_cookie and request.method in ("POST", "PUT", "PATCH", "DELETE"):
        csrf_cookie = request.cookies.get(settings.csrf_cookie_name)
        csrf_header = request.headers.get("X-CSRF-Token")
        if not verify_csrf_token(csrf_cookie, csrf_header):
            raise AppError(
                "CSRF validation failed. Please refresh the page and try again.",
                status_code=status.HTTP_403_FORBIDDEN,
                code="CSRF_INVALID",
            )

    try:
        payload = decode_token(token, expected_type="access")
    except jwt.ExpiredSignatureError as exc:
        raise AppError(
            "Your session has expired. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_EXPIRED",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppError(
            "Invalid authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
        ) from exc

    jti = payload.get("jti", "")
    try:
        admin_id = uuid.UUID(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise AppError(
            "Invalid authentication subject.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
        ) from exc

    # Single round-trip: fetch admin + token revocation status together
    row = db.execute(
        select(
            Admin,
            exists(select(1).where(RevokedToken.jti == jti)).label("is_revoked"),
        ).where(Admin.id == admin_id)
    ).first()
    if not row:
        raise AppError(
            "Administrator account not found or inactive.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
        )
    admin, revoked = row
    if revoked:
        raise AppError(
            "This session has been revoked. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_REVOKED",
        )
    if not admin.is_active:
        raise AppError(
            "Administrator account not found or inactive.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
        )

    request.state.access_payload = payload
    return admin


def get_current_admin(
    current_admin: Admin = Depends(get_authenticated_admin),
) -> Admin:
    if current_admin.must_change_credentials:
        raise AppError(
            "You must update your password before accessing the admin console.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="CREDENTIALS_CHANGE_REQUIRED",
        )
    return current_admin


class PaginationParams:
    def __init__(
        self,
        page: int = Query(default=1, ge=1, description="Page number (1-indexed)"),
        limit: int = Query(default=12, ge=1, le=100, description="Items per page (max 100)"),
    ) -> None:
        settings = get_settings()
        self.page = page
        self.limit = min(limit, settings.max_page_size)
        self.offset = (self.page - 1) * self.limit


def build_pagination_meta(total: int, page: int, limit: int) -> PaginationMeta:
    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1
    return PaginationMeta(page=page, limit=limit, total=total, total_pages=total_pages)
