from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, Request, Response, status
import jwt
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_authenticated_admin, is_token_revoked
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
from app.core.security import (
    clear_auth_cookies,
    create_token,
    decode_token,
    generate_csrf_token,
    hash_password,
    set_auth_cookies,
    verify_password,
)
from app.db.session import get_db
from app.models.entities import Admin, RevokedToken
from app.schemas.schemas import (
    APIResponse,
    AdminOut,
    AuthTokenResponse,
    LoginRequest,
    UpdateCredentialsRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])
logger = get_logger("app.auth")
settings = get_settings()


def _prune_expired_revocations(db: Session) -> None:
    now = datetime.now(timezone.utc)
    db.execute(delete(RevokedToken).where(RevokedToken.expires_at < now))


def _revoke_jti(db: Session, jti: str | None, exp_ts: int | float | None) -> None:
    if not jti or not exp_ts:
        return
    if db.get(RevokedToken, jti) is None:
        expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)
        db.add(RevokedToken(jti=jti, expires_at=expires_at))


@router.post("/login", response_model=APIResponse[AuthTokenResponse])
@limiter.limit(settings.rate_limit_login)
def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    identifier = payload.username_or_email.strip()
    admin = db.scalar(
        select(Admin).where(
            or_(Admin.username == identifier, Admin.email == identifier.lower())
        )
    )
    if not admin or not admin.is_active or not verify_password(payload.password, admin.password_hash):
        logger.warning("Failed admin login attempt")
        raise AppError(
            "Invalid username/email or password.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
        )

    access_token, _, _ = create_token(str(admin.id), token_type="access")
    refresh_token, _, _ = create_token(str(admin.id), token_type="refresh")
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, refresh_token, csrf_token)

    logger.info("Admin logged in successfully (admin_id=%s)", admin.id)
    return APIResponse(
        data=AuthTokenResponse(
            admin=AdminOut.model_validate(admin),
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60,
        )
    )


@router.post("/logout", response_model=APIResponse[dict])
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    _prune_expired_revocations(db)
    for cookie_name, expected_type in (
        (settings.access_cookie_name, "access"),
        (settings.refresh_cookie_name, "refresh"),
    ):
        tok = request.cookies.get(cookie_name)
        if tok:
            try:
                decoded = decode_token(tok, expected_type=expected_type)
                _revoke_jti(db, decoded.get("jti"), decoded.get("exp"))
            except jwt.InvalidTokenError:
                pass

    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        raw = auth_header.split(" ", 1)[1].strip()
        try:
            decoded = decode_token(raw, expected_type="access")
            _revoke_jti(db, decoded.get("jti"), decoded.get("exp"))
        except jwt.InvalidTokenError:
            pass

    db.commit()
    clear_auth_cookies(response)
    return APIResponse(data={"message": "Logged out successfully."})


@router.get("/me", response_model=APIResponse[AdminOut])
def get_me(current_admin: Admin = Depends(get_authenticated_admin)):
    return APIResponse(data=AdminOut.model_validate(current_admin))


@router.put("/credentials", response_model=APIResponse[AuthTokenResponse])
@limiter.limit(settings.rate_limit_login)
def update_credentials(
    request: Request,
    payload: UpdateCredentialsRequest,
    response: Response,
    current_admin: Admin = Depends(get_authenticated_admin),
    db: Session = Depends(get_db),
):
    """Update the signed-in admin's username, email, and/or password.

    Always requires current_password verification. Rotates auth cookies on success
    and clears must_change_credentials when a new password is set.
    """
    if not verify_password(payload.current_password, current_admin.password_hash):
        logger.warning(
            "Failed credential update attempt due to invalid current password (admin_id=%s)",
            current_admin.id,
        )
        raise AppError(
            "Current password is incorrect.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_CURRENT_PASSWORD",
        )

    username_changed = (
        payload.new_username is not None
        and payload.new_username != current_admin.username
    )
    email_changed = (
        payload.new_email is not None
        and payload.new_email != current_admin.email
    )
    password_changed = payload.new_password is not None

    if current_admin.must_change_credentials and not password_changed:
        raise AppError(
            "You must set a new password before continuing.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="PASSWORD_CHANGE_REQUIRED",
        )

    if not username_changed and not email_changed and not password_changed:
        raise AppError(
            "No changes detected. Provide a new username, email, or password.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="NO_CHANGES",
        )

    if password_changed and payload.new_password == payload.current_password:
        raise AppError(
            "New password must be different from your current password.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="PASSWORD_UNCHANGED",
        )

    if username_changed:
        conflict = db.scalar(
            select(Admin).where(
                Admin.username == payload.new_username,
                Admin.id != current_admin.id,
            )
        )
        if conflict:
            raise AppError(
                "That username is already in use.",
                status_code=status.HTTP_409_CONFLICT,
                code="USERNAME_TAKEN",
            )
        current_admin.username = payload.new_username

    if email_changed:
        conflict = db.scalar(
            select(Admin).where(
                Admin.email == payload.new_email,
                Admin.id != current_admin.id,
            )
        )
        if conflict:
            raise AppError(
                "That email address is already in use.",
                status_code=status.HTTP_409_CONFLICT,
                code="EMAIL_TAKEN",
            )
        current_admin.email = payload.new_email

    if password_changed:
        current_admin.password_hash = hash_password(payload.new_password)
        current_admin.must_change_credentials = False

    # Revoke current session tokens so old credentials/tokens cannot be reused
    _prune_expired_revocations(db)
    access_payload = getattr(request.state, "access_payload", None)
    if access_payload:
        _revoke_jti(db, access_payload.get("jti"), access_payload.get("exp"))

    refresh_tok = request.cookies.get(settings.refresh_cookie_name)
    if refresh_tok:
        try:
            decoded_refresh = decode_token(refresh_tok, expected_type="refresh")
            _revoke_jti(db, decoded_refresh.get("jti"), decoded_refresh.get("exp"))
        except jwt.InvalidTokenError:
            pass

    db.commit()
    db.refresh(current_admin)

    # Seamlessly issue fresh rotated cookies
    new_access, _, _ = create_token(str(current_admin.id), token_type="access")
    new_refresh, _, _ = create_token(str(current_admin.id), token_type="refresh")
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, new_access, new_refresh, csrf_token)

    logger.info(
        "Admin credentials updated (admin_id=%s, username_changed=%s, email_changed=%s, password_changed=%s)",
        current_admin.id,
        username_changed,
        email_changed,
        password_changed,
    )
    return APIResponse(
        data=AuthTokenResponse(
            admin=AdminOut.model_validate(current_admin),
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60,
        )
    )


@router.post("/refresh", response_model=APIResponse[AuthTokenResponse])
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    refresh_tok = request.cookies.get(settings.refresh_cookie_name)
    if not refresh_tok:
        raise AppError(
            "Refresh session missing. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
        )
    try:
        decoded = decode_token(refresh_tok, expected_type="refresh")
    except jwt.InvalidTokenError as exc:
        clear_auth_cookies(response)
        raise AppError(
            "Refresh session invalid or expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_INVALID",
        ) from exc

    old_jti = decoded.get("jti")
    if not old_jti or is_token_revoked(db, old_jti):
        clear_auth_cookies(response)
        raise AppError(
            "Refresh session revoked. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_REVOKED",
        )

    admin_id = uuid.UUID(decoded["sub"])
    admin = db.get(Admin, admin_id)
    if not admin or not admin.is_active:
        clear_auth_cookies(response)
        raise AppError(
            "Administrator account unavailable.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
        )

    # Rotate refresh token
    _prune_expired_revocations(db)
    _revoke_jti(db, old_jti, decoded.get("exp"))
    db.commit()

    new_access, _, _ = create_token(str(admin.id), token_type="access")
    new_refresh, _, _ = create_token(str(admin.id), token_type="refresh")
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, new_access, new_refresh, csrf_token)

    return APIResponse(
        data=AuthTokenResponse(
            admin=AdminOut.model_validate(admin),
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60,
        )
    )
