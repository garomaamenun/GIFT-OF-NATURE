from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from app.api.deps import get_current_admin
from app.core.cache import public_cache
from app.core.config import get_settings
from app.core.events import notify_content_updated
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
from app.db.base import utcnow
from app.db.session import get_db
from app.models.entities import Admin, Portfolio
from app.schemas.schemas import APIResponse, PortfolioOut, PortfolioUpdate
from app.services.serializers import serialize_portfolio
from app.services.storage import get_storage_service, safe_delete_object
from app.services.validators import (
    generate_object_key,
    strip_control_chars,
    validate_image_bytes,
)

router = APIRouter(prefix="/portfolio", tags=["Portfolio"])
logger = get_logger("app.portfolio")
settings = get_settings()


def _get_or_create_portfolio(db: Session, *, persist: bool = False) -> Portfolio | None:
    record = db.scalar(select(Portfolio).limit(1))
    if record is None and persist:
        record = Portfolio()
        db.add(record)
        db.commit()
        db.refresh(record)
    return record


@router.get("", response_model=APIResponse[PortfolioOut])
def get_public_portfolio(db: Session = Depends(get_db)):
    hit, cached = public_cache.get("portfolio", "public")
    if hit:
        return cached
    record = _get_or_create_portfolio(db, persist=False)
    response = APIResponse(data=serialize_portfolio(record, public_only=True))
    public_cache.set("portfolio", "public", response, ttl_seconds=60.0)
    return response


@router.get("/image")
def get_profile_image(db: Session = Depends(get_db)):
    record = db.scalar(
        select(Portfolio).options(undefer(Portfolio.profile_image_data)).limit(1)
    )
    if record is None:
        raise AppError("Profile image not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    if record.profile_image_data and record.profile_image_mime:
        return Response(
            content=record.profile_image_data,
            media_type=record.profile_image_mime,
            headers={
                "Cache-Control": "public, max-age=3600",
                "X-Content-Type-Options": "nosniff",
            },
        )

    if record.profile_image_key and settings.r2_configured:
        url = get_storage_service().get_public_image_url(record.profile_image_key)
        if url:
            return RedirectResponse(url=url, status_code=status.HTTP_302_FOUND)

    raise AppError("Profile image not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")


@router.get("/admin", response_model=APIResponse[PortfolioOut])
def get_admin_portfolio(
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    record = _get_or_create_portfolio(db, persist=True)
    return APIResponse(data=serialize_portfolio(record, public_only=False))


@router.put("", response_model=APIResponse[PortfolioOut])
def update_portfolio(
    payload: PortfolioUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    record = _get_or_create_portfolio(db, persist=True)
    fields = payload.model_fields_set

    if "full_name" in fields and payload.full_name is not None:
        record.full_name = strip_control_chars(payload.full_name)
    if "headline" in fields and payload.headline is not None:
        record.headline = strip_control_chars(payload.headline)
    if "biography" in fields and payload.biography is not None:
        record.biography = strip_control_chars(payload.biography)
    if "email" in fields:
        record.email = str(payload.email) if payload.email else None
    if "location" in fields:
        record.location = strip_control_chars(payload.location) if payload.location else None
    if "site_title" in fields and payload.site_title is not None:
        record.site_title = strip_control_chars(payload.site_title) or "EduPortfolio"
    if "site_tagline" in fields and payload.site_tagline is not None:
        record.site_tagline = strip_control_chars(payload.site_tagline)
    if "education" in fields and payload.education is not None:
        record.education = [item.model_dump() for item in payload.education]
    if "skills" in fields and payload.skills is not None:
        record.skills = [strip_control_chars(s) for s in payload.skills if s.strip()]
    if "experience" in fields and payload.experience is not None:
        record.experience = [item.model_dump() for item in payload.experience]
    if "achievements" in fields and payload.achievements is not None:
        record.achievements = [item.model_dump() for item in payload.achievements]
    if "social_links" in fields and payload.social_links is not None:
        record.social_links = payload.social_links.model_dump(exclude_none=True)
    if "public_fields" in fields and payload.public_fields is not None:
        merged = dict(record.public_fields or {})
        merged.update(payload.public_fields)
        record.public_fields = merged

    db.commit()
    db.refresh(record)
    logger.info("Admin %s updated portfolio profile", admin.id)
    notify_content_updated([["portfolio"]])
    return APIResponse(data=serialize_portfolio(record, public_only=False))


@router.post("/image", response_model=APIResponse[PortfolioOut])
@limiter.limit(settings.rate_limit_upload)
async def upload_profile_image(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    record = _get_or_create_portfolio(db, persist=True)
    data = await file.read()
    _, mime_type, ext = validate_image_bytes(
        data, file.filename, file.content_type, settings.max_image_size_bytes
    )

    old_key = record.profile_image_key

    if settings.r2_configured:
        object_key = generate_object_key("portfolio/avatar", ext)
        get_storage_service().upload_bytes(object_key, data, mime_type)

        try:
            record.profile_image_key = object_key
            record.profile_image_data = None
            record.profile_image_mime = None
            record.updated_at = utcnow()
            db.commit()
        except Exception:
            db.rollback()
            safe_delete_object(db, object_key, "portfolio_image_db_failure")
            raise

        if old_key and old_key != object_key:
            safe_delete_object(db, old_key, "portfolio_image_replaced")
    else:
        record.profile_image_data = data
        record.profile_image_mime = mime_type
        record.profile_image_key = None
        record.updated_at = utcnow()
        db.commit()

    db.refresh(record)
    logger.info("Admin %s updated portfolio profile image", admin.id)
    notify_content_updated([["portfolio"]])
    return APIResponse(data=serialize_portfolio(record, public_only=False))


@router.delete("/image", response_model=APIResponse[PortfolioOut])
def delete_profile_image(
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    record = _get_or_create_portfolio(db, persist=True)
    old_key = record.profile_image_key
    record.profile_image_data = None
    record.profile_image_mime = None
    record.profile_image_key = None
    record.updated_at = utcnow()
    db.commit()

    if old_key and settings.r2_configured:
        safe_delete_object(db, old_key, "portfolio_image_deleted")

    db.refresh(record)
    logger.info("Admin %s removed portfolio profile image", admin.id)
    notify_content_updated([["portfolio"]])
    return APIResponse(data=serialize_portfolio(record, public_only=False))
