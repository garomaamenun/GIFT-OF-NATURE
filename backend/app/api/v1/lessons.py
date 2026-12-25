import uuid

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import PaginationParams, build_pagination_meta, get_current_admin
from app.core.cache import public_cache
from app.core.config import get_settings
from app.core.events import notify_content_updated
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models.entities import Admin, Chapter, Course, Lesson, Material, PublicationStatus
from app.schemas.schemas import (
    APIResponse,
    ChapterOutlineLesson,
    ChapterOutlineOut,
    LessonCreate,
    LessonDetailOut,
    LessonNavRef,
    LessonSummaryOut,
    LessonUpdate,
    PaginatedResponse,
)
from app.services.serializers import (
    serialize_lesson_summary,
    serialize_material,
    youtube_thumbnail_url,
)
# PLACEHOLDER: Re-enable Cloudflare R2 storage imports once R2 credentials are configured
# from app.services.storage import get_storage_service, safe_delete_object
from app.services.validators import (
    extract_youtube_video_id,
    generate_unique_slug,
    # generate_object_key,
    sanitize_slug,
    strip_control_chars,
    # validate_image_bytes,
)

router = APIRouter(tags=["Lessons"])
logger = get_logger("app.lessons")
settings = get_settings()


@router.get("/chapters/{chapter_id}/lessons", response_model=APIResponse[list[LessonSummaryOut]])
def list_public_chapter_lessons(chapter_id: uuid.UUID, db: Session = Depends(get_db)):
    chapter = db.scalars(
        select(Chapter).where(Chapter.id == chapter_id).options(joinedload(Chapter.course))
    ).first()
    if (
        not chapter
        or chapter.status != PublicationStatus.PUBLISHED.value
        or chapter.course.status != PublicationStatus.PUBLISHED.value
    ):
        raise AppError("Section not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    lessons = (
        db.scalars(
            select(Lesson)
            .where(
                Lesson.chapter_id == chapter_id,
                Lesson.status == PublicationStatus.PUBLISHED.value,
            )
            .options(joinedload(Lesson.chapter).joinedload(Chapter.course))
            .order_by(Lesson.position.asc(), Lesson.created_at.asc())
        )
        .unique()
        .all()
    )
    return APIResponse(data=[serialize_lesson_summary(l) for l in lessons])


@router.get("/lessons", response_model=PaginatedResponse[LessonSummaryOut])
def list_public_lessons(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    course: str | None = Query(default=None, description="Course slug"),
    db: Session = Depends(get_db),
):
    cache_key = (
        f"pub:{pagination.page}:{pagination.limit}:"
        f"{(search or '').strip().lower()}:{(course or '').strip().lower()}"
    )
    hit, cached = public_cache.get("lessons", cache_key)
    if hit:
        return cached

    total_col = func.count(Lesson.id).over().label("total_count")
    stmt = (
        select(Lesson, total_col)
        .join(Lesson.chapter)
        .join(Chapter.course)
        .where(
            Lesson.status == PublicationStatus.PUBLISHED.value,
            Chapter.status == PublicationStatus.PUBLISHED.value,
            Course.status == PublicationStatus.PUBLISHED.value,
        )
    )
    count_stmt = (
        select(func.count(Lesson.id))
        .join(Lesson.chapter)
        .join(Chapter.course)
        .where(
            Lesson.status == PublicationStatus.PUBLISHED.value,
            Chapter.status == PublicationStatus.PUBLISHED.value,
            Course.status == PublicationStatus.PUBLISHED.value,
        )
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(Lesson.title.ilike(term), Lesson.description.ilike(term))
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if course and course.strip():
        stmt = stmt.where(Course.slug == course.strip())
        count_stmt = count_stmt.where(Course.slug == course.strip())

    rows = (
        db.execute(
            stmt.options(joinedload(Lesson.chapter).joinedload(Chapter.course))
            .order_by(Lesson.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    if rows:
        total = int(rows[0][1])
    elif pagination.offset > 0:
        total = db.scalar(count_stmt) or 0
    else:
        total = 0

    response = PaginatedResponse(
        data=[serialize_lesson_summary(r[0]) for r in rows],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )
    public_cache.set("lessons", cache_key, response, ttl_seconds=60.0)
    return response


@router.get("/lessons/admin/all", response_model=PaginatedResponse[LessonSummaryOut])
def list_admin_lessons(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    total_col = func.count(Lesson.id).over().label("total_count")
    stmt = select(Lesson, total_col)
    count_stmt = select(func.count(Lesson.id))
    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(Lesson.title.ilike(term), Lesson.slug.ilike(term))
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if status_filter and status_filter.strip():
        stmt = stmt.where(Lesson.status == status_filter.strip().lower())
        count_stmt = count_stmt.where(Lesson.status == status_filter.strip().lower())

    rows = (
        db.execute(
            stmt.options(joinedload(Lesson.chapter).joinedload(Chapter.course))
            .order_by(Lesson.updated_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    if rows:
        total = int(rows[0][1])
    elif pagination.offset > 0:
        total = db.scalar(count_stmt) or 0
    else:
        total = 0

    return PaginatedResponse(
        data=[serialize_lesson_summary(r[0]) for r in rows],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )


@router.get("/lessons/{slug}", response_model=APIResponse[LessonDetailOut])
def get_public_lesson(slug: str, db: Session = Depends(get_db)):
    cache_key = f"pub:{slug}"
    hit, cached = public_cache.get("lesson", cache_key)
    if hit:
        return cached
    lesson = (
        db.scalars(
            select(Lesson)
            .join(Lesson.chapter)
            .join(Chapter.course)
            .where(
                Lesson.slug == slug,
                Lesson.status == PublicationStatus.PUBLISHED.value,
                Chapter.status == PublicationStatus.PUBLISHED.value,
                Course.status == PublicationStatus.PUBLISHED.value,
            )
            .options(
                joinedload(Lesson.chapter).joinedload(Chapter.course),
                selectinload(Lesson.materials).joinedload(Material.category),
            )
        )
        .unique()
        .first()
    )
    if not lesson:
        raise AppError("Story not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    course = lesson.chapter.course
    # Build ordered published outline across the entire course for prev/next navigation
    published_chapters = (
        db.scalars(
            select(Chapter)
            .where(
                Chapter.course_id == course.id,
                Chapter.status == PublicationStatus.PUBLISHED.value,
            )
            .options(selectinload(Chapter.lessons))
            .order_by(Chapter.position.asc(), Chapter.created_at.asc())
        )
        .unique()
        .all()
    )

    outline: list[ChapterOutlineOut] = []
    ordered_lessons: list[Lesson] = []
    for ch in published_chapters:
        pub_lessons = sorted(
            [l for l in ch.lessons if l.status == PublicationStatus.PUBLISHED.value],
            key=lambda x: (x.position, x.created_at),
        )
        outline.append(
            ChapterOutlineOut(
                id=ch.id,
                title=ch.title,
                slug=ch.slug,
                position=ch.position,
                status=ch.status,
                lessons=[
                    ChapterOutlineLesson(
                        id=l.id,
                        title=l.title,
                        slug=l.slug,
                        position=l.position,
                        duration_seconds=l.duration_seconds,
                        status=l.status,
                    )
                    for l in pub_lessons
                ],
            )
        )
        ordered_lessons.extend(pub_lessons)

    prev_ref: LessonNavRef | None = None
    next_ref: LessonNavRef | None = None
    for idx, item in enumerate(ordered_lessons):
        if item.id == lesson.id:
            if idx > 0:
                p = ordered_lessons[idx - 1]
                prev_ref = LessonNavRef(id=p.id, title=p.title, slug=p.slug)
            if idx < len(ordered_lessons) - 1:
                n = ordered_lessons[idx + 1]
                next_ref = LessonNavRef(id=n.id, title=n.title, slug=n.slug)
            break

    pub_materials = [
        serialize_material(m)
        for m in (lesson.materials or [])
        if m.status == PublicationStatus.PUBLISHED.value
    ]
    # PLACEHOLDER: Custom R2 lesson thumbnails disabled while Cloudflare R2 is a placeholder;
    # falls back to YouTube's built-in thumbnail URL.
    # storage = get_storage_service()
    # thumb = storage.get_public_image_url(lesson.thumbnail_key) or youtube_thumbnail_url(
    #     lesson.youtube_video_id
    # )
    thumb = youtube_thumbnail_url(lesson.youtube_video_id) if lesson.youtube_video_id else None

    response = APIResponse(
        data=LessonDetailOut(
            id=lesson.id,
            title=lesson.title,
            slug=lesson.slug,
            description=lesson.description,
            youtube_video_id=lesson.youtube_video_id,
            thumbnail_url=thumb,
            objectives=list(lesson.objectives or []),
            duration_seconds=lesson.duration_seconds,
            position=lesson.position,
            status=lesson.status,
            course={"id": str(course.id), "title": course.title, "slug": course.slug},
            chapter={
                "id": str(lesson.chapter.id),
                "title": lesson.chapter.title,
                "slug": lesson.chapter.slug,
                "description": lesson.chapter.description,
            },
            materials=pub_materials,
            outline=outline,
            previous_lesson=prev_ref,
            next_lesson=next_ref,
            created_at=lesson.created_at,
            updated_at=lesson.updated_at,
        )
    )
    public_cache.set("lesson", cache_key, response, ttl_seconds=60.0)
    return response


@router.post(
    "/chapters/{chapter_id}/lessons",
    response_model=APIResponse[LessonSummaryOut],
    status_code=status.HTTP_201_CREATED,
)
def create_lesson(
    chapter_id: uuid.UUID,
    payload: LessonCreate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    chapter = db.get(Chapter, chapter_id)
    if not chapter:
        raise AppError("Section not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    video_id = (
        extract_youtube_video_id(payload.youtube_url)
        if payload.youtube_url and payload.youtube_url.strip()
        else None
    )
    if payload.slug and payload.slug.strip():
        slug = sanitize_slug(payload.slug, payload.title)
        if db.scalar(select(Lesson).where(Lesson.slug == slug)):
            raise AppError(
                f"A lesson with slug '{slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
    else:
        slug = generate_unique_slug(
            payload.title,
            lambda s: db.scalar(select(Lesson.id).where(Lesson.slug == s)) is not None,
            fallback_prefix="lesson",
        )

    position = payload.position
    if position == 0:
        max_pos = db.scalar(
            select(func.max(Lesson.position)).where(Lesson.chapter_id == chapter_id)
        )
        if max_pos is not None:
            position = max_pos + 1

    lesson = Lesson(
        chapter_id=chapter_id,
        title=strip_control_chars(payload.title),
        slug=slug,
        description=strip_control_chars(payload.description),
        youtube_video_id=video_id,
        objectives=payload.objectives,
        duration_seconds=payload.duration_seconds,
        position=position,
        status=payload.status.value,
    )
    db.add(lesson)
    db.commit()
    lesson = db.scalars(
        select(Lesson)
        .where(Lesson.id == lesson.id)
        .options(joinedload(Lesson.chapter).joinedload(Chapter.course))
    ).first()
    logger.info("Admin %s created lesson %s", admin.id, lesson.id)
    notify_content_updated([["lessons"], ["lesson"], ["courses"], ["course"], ["dashboard"]])
    return APIResponse(data=serialize_lesson_summary(lesson))


@router.put("/lessons/{lesson_id}", response_model=APIResponse[LessonSummaryOut])
def update_lesson(
    lesson_id: uuid.UUID,
    payload: LessonUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    lesson = db.get(Lesson, lesson_id)
    if not lesson:
        raise AppError("Story not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        cleaned = strip_control_chars(payload.title)
        if not cleaned:
            raise AppError("Story title cannot be blank.", status_code=422, code="VALIDATION_ERROR")
        lesson.title = cleaned
    if "slug" in fields and payload.slug is not None:
        new_slug = sanitize_slug(payload.slug, lesson.title)
        if db.scalar(select(Lesson).where(Lesson.slug == new_slug, Lesson.id != lesson_id)):
            raise AppError(
                f"A lesson with slug '{new_slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
        lesson.slug = new_slug
    if "description" in fields and payload.description is not None:
        lesson.description = strip_control_chars(payload.description)
    if "youtube_url" in fields:
        if payload.youtube_url and payload.youtube_url.strip():
            lesson.youtube_video_id = extract_youtube_video_id(payload.youtube_url)
        else:
            lesson.youtube_video_id = None
    if "objectives" in fields and payload.objectives is not None:
        lesson.objectives = payload.objectives
    if "duration_seconds" in fields:
        lesson.duration_seconds = payload.duration_seconds
    if "position" in fields and payload.position is not None:
        lesson.position = payload.position
    if "status" in fields and payload.status is not None:
        lesson.status = payload.status.value
    if "chapter_id" in fields and payload.chapter_id is not None:
        if not db.get(Chapter, payload.chapter_id):
            raise AppError("Target section not found.", status_code=404, code="NOT_FOUND")
        lesson.chapter_id = payload.chapter_id

    db.commit()
    lesson = db.scalars(
        select(Lesson)
        .where(Lesson.id == lesson.id)
        .options(joinedload(Lesson.chapter).joinedload(Chapter.course))
    ).first()
    logger.info("Admin %s updated lesson %s", admin.id, lesson_id)
    notify_content_updated([["lessons"], ["lesson"], ["courses"], ["course"], ["dashboard"]])
    return APIResponse(data=serialize_lesson_summary(lesson))


# PLACEHOLDER: Lesson thumbnail upload disabled while Cloudflare R2 is a placeholder.
# Uncomment this endpoint (and storage imports above) once R2 credentials are configured.
# @router.post("/lessons/{lesson_id}/thumbnail", response_model=APIResponse[LessonSummaryOut])
# @limiter.limit(settings.rate_limit_upload)
# async def upload_lesson_thumbnail(
#     request: Request,
#     lesson_id: uuid.UUID,
#     file: UploadFile = File(...),
#     db: Session = Depends(get_db),
#     admin: Admin = Depends(get_current_admin),
# ):
#     lesson = db.get(Lesson, lesson_id)
#     if not lesson:
#         raise AppError("Story not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
#
#     data = await file.read()
#     _, mime_type, ext = validate_image_bytes(
#         data, file.filename, file.content_type, settings.max_image_size_bytes
#     )
#     object_key = generate_object_key("lessons/thumbnails", ext)
#     old_key = lesson.thumbnail_key
#     get_storage_service().upload_bytes(object_key, data, mime_type)
#
#     try:
#         lesson.thumbnail_key = object_key
#         db.commit()
#     except Exception:
#         db.rollback()
#         safe_delete_object(db, object_key, "lesson_thumbnail_db_failure")
#         raise
#
#     if old_key and old_key != object_key:
#         safe_delete_object(db, old_key, "lesson_thumbnail_replaced")
#
#     lesson = db.scalars(
#         select(Lesson)
#         .where(Lesson.id == lesson.id)
#         .options(joinedload(Lesson.chapter).joinedload(Chapter.course))
#     ).first()
#     logger.info("Admin %s uploaded thumbnail for lesson %s", admin.id, lesson_id)
#     return APIResponse(data=serialize_lesson_summary(lesson))


@router.delete("/lessons/{lesson_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lesson(
    lesson_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    lesson = db.get(Lesson, lesson_id)
    if not lesson:
        raise AppError("Story not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    # PLACEHOLDER: Re-enable R2 thumbnail cleanup once Cloudflare R2 is configured
    # old_key = lesson.thumbnail_key
    db.delete(lesson)
    db.commit()
    # if old_key:
    #     safe_delete_object(db, old_key, "lesson_deleted")
    logger.info("Admin %s deleted lesson %s", admin.id, lesson_id)
    notify_content_updated([["lessons"], ["lesson"], ["courses"], ["course"], ["dashboard"]])
    return Response(status_code=status.HTTP_204_NO_CONTENT)
