import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import PaginationParams, build_pagination_meta, get_current_admin
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models.entities import Admin, ContactMessage
from app.schemas.schemas import (
    APIResponse,
    ContactCreate,
    ContactMessageOut,
    ContactMessagePatch,
    PaginatedResponse,
)
from app.services.email import resolve_owner_email, send_contact_notification_safe

router = APIRouter(prefix="/contact", tags=["Contact"])
logger = get_logger("app.contact")
settings = get_settings()


@router.post("", response_model=APIResponse[dict], status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_contact)
def submit_contact_message(
    request: Request,
    payload: ContactCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    # Silent honeypot trap for automated spam bots
    if payload.website and payload.website.strip():
        return APIResponse(data={"message": "Thank you! Your message has been received."})

    msg = ContactMessage(
        sender_name=payload.sender_name,
        sender_email=str(payload.sender_email).lower(),
        subject=payload.subject,
        message=payload.message,
        is_read=False,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    logger.info("New contact message received (id=%s)", msg.id)

    owner_email = resolve_owner_email(db)
    background_tasks.add_task(
        send_contact_notification_safe,
        to_email=owner_email,
        message_id=msg.id,
        sender_name=msg.sender_name,
        sender_email=msg.sender_email,
        subject=msg.subject,
        message=msg.message,
        submitted_at=msg.created_at,
    )

    return APIResponse(data={"message": "Thank you! Your message has been received."})


@router.get("/messages", response_model=PaginatedResponse[ContactMessageOut])
def list_contact_messages(
    pagination: PaginationParams = Depends(),
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    stmt = select(ContactMessage)
    count_stmt = select(func.count(ContactMessage.id))
    if unread_only:
        stmt = stmt.where(ContactMessage.is_read.is_(False))
        count_stmt = count_stmt.where(ContactMessage.is_read.is_(False))

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(ContactMessage.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return PaginatedResponse(
        data=[ContactMessageOut.model_validate(m) for m in rows],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )


@router.patch("/messages/{message_id}", response_model=APIResponse[ContactMessageOut])
def update_message_read_status(
    message_id: uuid.UUID,
    payload: ContactMessagePatch,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    msg = db.get(ContactMessage, message_id)
    if not msg:
        raise AppError("Message not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    msg.is_read = payload.is_read
    db.commit()
    db.refresh(msg)
    logger.info("Admin %s marked message %s is_read=%s", admin.id, message_id, payload.is_read)
    return APIResponse(data=ContactMessageOut.model_validate(msg))


@router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact_message(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    msg = db.get(ContactMessage, message_id)
    if not msg:
        raise AppError("Message not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    db.delete(msg)
    db.commit()
    logger.info("Admin %s deleted contact message %s", admin.id, message_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
