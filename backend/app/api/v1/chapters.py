import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_admin
from app.core.events import notify_content_updated
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.db.session import get_db
from app.models.entities import Admin, Chapter, Course
from app.schemas.schemas import (
    APIResponse,
    ChapterCreate,
    ChapterOut,
    ChapterReorderRequest,
    ChapterUpdate,
)
from app.services.serializers import serialize_chapter
# PLACEHOLDER: Re-enable R2 cleanup import once Cloudflare R2 is configured
# from app.services.storage import safe_delete_object
from app.services.validators import generate_unique_slug, sanitize_slug, strip_control_chars

router = APIRouter(tags=["Chapters"])
logger = get_logger("app.chapters")


@router.get("/courses/{course_id}/chapters/admin", response_model=APIResponse[list[ChapterOut]])
def admin_list_chapters(
    course_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    if not db.get(Course, course_id):
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    chapters = (
        db.scalars(
            select(Chapter)
            .where(Chapter.course_id == course_id)
            .options(selectinload(Chapter.lessons))
            .order_by(Chapter.position.asc(), Chapter.created_at.asc())
        )
        .unique()
        .all()
    )
    return APIResponse(
        data=[serialize_chapter(c, include_lessons=True, public_only=False) for c in chapters]
    )


@router.post(
    "/courses/{course_id}/chapters",
    response_model=APIResponse[ChapterOut],
    status_code=status.HTTP_201_CREATED,
)
def create_chapter(
    course_id: uuid.UUID,
    payload: ChapterCreate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    course = db.get(Course, course_id)
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    if payload.slug and payload.slug.strip():
        slug = sanitize_slug(payload.slug, payload.title)
        existing = db.scalar(
            select(Chapter).where(Chapter.course_id == course_id, Chapter.slug == slug)
        )
        if existing:
            raise AppError(
                f"A section with slug '{slug}' already exists in this publication.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
    else:
        slug = generate_unique_slug(
            payload.title,
            lambda s: db.scalar(
                select(Chapter.id).where(Chapter.course_id == course_id, Chapter.slug == s)
            )
            is not None,
            fallback_prefix="chapter",
        )

    position = payload.position
    if position == 0:
        max_pos = db.scalar(
            select(func.max(Chapter.position)).where(Chapter.course_id == course_id)
        )
        if max_pos is not None:
            position = max_pos + 1

    chapter = Chapter(
        course_id=course_id,
        title=strip_control_chars(payload.title),
        slug=slug,
        description=strip_control_chars(payload.description) if payload.description else None,
        position=position,
        status=payload.status.value,
    )
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    logger.info("Admin %s created chapter %s in course %s", admin.id, chapter.id, course_id)
    notify_content_updated([["course"], ["courses"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_chapter(chapter, include_lessons=True, public_only=False))


@router.put("/courses/{course_id}/chapters/reorder", response_model=APIResponse[list[ChapterOut]])
def reorder_chapters(
    course_id: uuid.UUID,
    payload: ChapterReorderRequest,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    chapters = (
        db.scalars(
            select(Chapter)
            .where(Chapter.course_id == course_id)
            .options(selectinload(Chapter.lessons))
        )
        .unique()
        .all()
    )
    by_id = {ch.id: ch for ch in chapters}
    for idx, ch_id in enumerate(payload.chapter_ids):
        if ch_id not in by_id:
            raise AppError(
                "One or more sections do not belong to this publication.",
                status_code=status.HTTP_400_BAD_REQUEST,
                code="INVALID_CHAPTER_ORDER",
            )
        by_id[ch_id].position = idx

    db.commit()
    ordered = sorted(chapters, key=lambda c: (c.position, c.created_at))
    logger.info("Admin %s reordered chapters in course %s", admin.id, course_id)
    notify_content_updated([["course"], ["courses"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(
        data=[serialize_chapter(c, include_lessons=True, public_only=False) for c in ordered]
    )


@router.put("/chapters/{chapter_id}", response_model=APIResponse[ChapterOut])
def update_chapter(
    chapter_id: uuid.UUID,
    payload: ChapterUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    chapter = db.get(Chapter, chapter_id)
    if not chapter:
        raise AppError("Section not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        cleaned = strip_control_chars(payload.title)
        if not cleaned:
            raise AppError("Section title cannot be blank.", status_code=422, code="VALIDATION_ERROR")
        chapter.title = cleaned
    if "slug" in fields and payload.slug is not None:
        new_slug = sanitize_slug(payload.slug, chapter.title)
        existing = db.scalar(
            select(Chapter).where(
                Chapter.course_id == chapter.course_id,
                Chapter.slug == new_slug,
                Chapter.id != chapter_id,
            )
        )
        if existing:
            raise AppError(
                f"A section with slug '{new_slug}' already exists in this publication.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
        chapter.slug = new_slug
    if "description" in fields:
        chapter.description = (
            strip_control_chars(payload.description) if payload.description else None
        )
    if "position" in fields and payload.position is not None:
        chapter.position = payload.position
    if "status" in fields and payload.status is not None:
        chapter.status = payload.status.value

    db.commit()
    chapter = db.scalars(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(selectinload(Chapter.lessons))
    ).unique().first()
    logger.info("Admin %s updated chapter %s", admin.id, chapter_id)
    notify_content_updated([["course"], ["courses"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_chapter(chapter, include_lessons=True, public_only=False))


@router.delete("/chapters/{chapter_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chapter(
    chapter_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    chapter = db.scalars(
        select(Chapter).where(Chapter.id == chapter_id).options(selectinload(Chapter.lessons))
    ).unique().first()
    if not chapter:
        raise AppError("Section not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    # PLACEHOLDER: Re-enable R2 thumbnail cleanup once Cloudflare R2 is configured
    # keys = [les.thumbnail_key for les in chapter.lessons if les.thumbnail_key]
    db.delete(chapter)
    db.commit()

    # for key in keys:
    #     safe_delete_object(db, key, "chapter_deleted")

    logger.info("Admin %s deleted chapter %s", admin.id, chapter_id)
    notify_content_updated([["course"], ["courses"], ["lessons"], ["lesson"], ["dashboard"]])
    return Response(status_code=status.HTTP_204_NO_CONTENT)
