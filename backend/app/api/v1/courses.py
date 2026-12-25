import uuid

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload, undefer

from app.api.deps import PaginationParams, build_pagination_meta, get_current_admin
from app.core.cache import public_cache
from app.core.config import get_settings
from app.core.events import notify_content_updated
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
from app.db.base import utcnow
from app.db.session import get_db
from app.models.entities import (
    Admin,
    Category,
    Chapter,
    Course,
    Lesson,
    Material,
    PublicationStatus,
)
from app.schemas.schemas import (
    APIResponse,
    CategoryBrief,
    ChapterOut,
    CourseCreate,
    CourseDetailOut,
    CourseSummaryOut,
    CourseUpdate,
    PaginatedResponse,
)
from app.services.serializers import (
    serialize_chapter,
    serialize_course_detail,
    serialize_course_summary,
)
from app.services.storage import get_storage_service, safe_delete_object
from app.services.validators import (
    generate_object_key,
    generate_unique_slug,
    sanitize_slug,
    strip_control_chars,
    validate_image_bytes,
)

router = APIRouter(prefix="/courses", tags=["Courses"])
logger = get_logger("app.courses")
settings = get_settings()


def _course_query_options():
    return (
        joinedload(Course.category),
        selectinload(Course.chapters).selectinload(Chapter.lessons),
        selectinload(Course.materials),
    )


def _course_summary_columns(*, public_only: bool):
    pub = PublicationStatus.PUBLISHED.value
    ch_sub = select(func.count(Chapter.id)).where(Chapter.course_id == Course.id)
    les_sub = (
        select(func.count(Lesson.id))
        .join(Chapter, Lesson.chapter_id == Chapter.id)
        .where(Chapter.course_id == Course.id)
    )
    mat_sub = select(func.count(Material.id)).where(Material.course_id == Course.id)
    if public_only:
        ch_sub = ch_sub.where(Chapter.status == pub)
        les_sub = les_sub.where(Chapter.status == pub, Lesson.status == pub)
        mat_sub = mat_sub.where(Material.status == pub)
    return (
        ch_sub.correlate(Course).scalar_subquery().label("chapter_count"),
        les_sub.correlate(Course).scalar_subquery().label("lesson_count"),
        mat_sub.correlate(Course).scalar_subquery().label("material_count"),
    )


def _serialize_course_summary_row(
    course: Course, chapter_count: int, lesson_count: int, material_count: int
) -> CourseSummaryOut:
    thumbnail_url: str | None = None
    if course.thumbnail_mime:
        version = int(course.updated_at.timestamp() * 1000) if course.updated_at else 1
        thumbnail_url = f"{settings.api_v1_prefix}/courses/{course.id}/thumbnail?v={version}"
    elif course.thumbnail_key and settings.r2_configured:
        thumbnail_url = get_storage_service().get_public_image_url(course.thumbnail_key)

    cat_brief = (
        CategoryBrief(
            id=course.category.id, name=course.category.name, slug=course.category.slug
        )
        if course.category
        else None
    )
    return CourseSummaryOut(
        id=course.id,
        category_id=course.category_id,
        category=cat_brief,
        title=course.title,
        slug=course.slug,
        description=course.description,
        thumbnail_url=thumbnail_url,
        difficulty=course.difficulty,
        status=course.status,
        is_featured=course.is_featured,
        chapter_count=int(chapter_count or 0),
        lesson_count=int(lesson_count or 0),
        material_count=int(material_count or 0),
        created_at=course.created_at,
        updated_at=course.updated_at,
    )


@router.get("", response_model=PaginatedResponse[CourseSummaryOut])
def list_public_courses(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, description="Category slug"),
    difficulty: str | None = Query(default=None),
    featured: bool | None = Query(default=None),
    db: Session = Depends(get_db),
):
    cache_key = (
        f"pub:{pagination.page}:{pagination.limit}:"
        f"{(search or '').strip().lower()}:{(category or '').strip().lower()}:"
        f"{(difficulty or '').strip().lower()}:{featured}"
    )
    hit, cached = public_cache.get("courses", cache_key)
    if hit:
        return cached

    ch_cnt_col, les_cnt_col, mat_cnt_col = _course_summary_columns(public_only=True)
    total_col = func.count(Course.id).over().label("total_count")
    stmt = select(Course, ch_cnt_col, les_cnt_col, mat_cnt_col, total_col).where(
        Course.status == PublicationStatus.PUBLISHED.value
    )
    count_stmt = select(func.count(Course.id)).where(Course.status == PublicationStatus.PUBLISHED.value)

    if search and search.strip():
        escaped = (
            search.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        cond = Course.title.ilike(f"%{escaped}%", escape="\\")
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    if category and category.strip():
        stmt = stmt.join(Course.category).where(Category.slug == category.strip())
        count_stmt = count_stmt.join(Course.category).where(Category.slug == category.strip())

    if difficulty and difficulty.strip():
        stmt = stmt.where(Course.difficulty == difficulty.strip().lower())
        count_stmt = count_stmt.where(Course.difficulty == difficulty.strip().lower())

    if featured is not None:
        stmt = stmt.where(Course.is_featured == featured)
        count_stmt = count_stmt.where(Course.is_featured == featured)

    rows = (
        db.execute(
            stmt.options(joinedload(Course.category))
            .order_by(Course.is_featured.desc(), Course.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    if rows:
        total = int(rows[0][4])
    elif pagination.offset > 0:
        total = db.scalar(count_stmt) or 0
    else:
        total = 0

    response = PaginatedResponse(
        data=[_serialize_course_summary_row(r[0], r[1], r[2], r[3]) for r in rows],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )
    public_cache.set("courses", cache_key, response, ttl_seconds=60.0)
    return response


@router.get("/admin/all", response_model=PaginatedResponse[CourseSummaryOut])
def list_admin_courses(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    ch_cnt_col, les_cnt_col, mat_cnt_col = _course_summary_columns(public_only=False)
    total_col = func.count(Course.id).over().label("total_count")
    stmt = select(Course, ch_cnt_col, les_cnt_col, mat_cnt_col, total_col)
    count_stmt = select(func.count(Course.id))
    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(Course.title.ilike(term), Course.slug.ilike(term))
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if status_filter and status_filter.strip():
        stmt = stmt.where(Course.status == status_filter.strip().lower())
        count_stmt = count_stmt.where(Course.status == status_filter.strip().lower())

    rows = (
        db.execute(
            stmt.options(joinedload(Course.category))
            .order_by(Course.updated_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    if rows:
        total = int(rows[0][4])
    elif pagination.offset > 0:
        total = db.scalar(count_stmt) or 0
    else:
        total = 0

    return PaginatedResponse(
        data=[_serialize_course_summary_row(r[0], r[1], r[2], r[3]) for r in rows],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )


@router.get("/admin/{course_id}", response_model=APIResponse[CourseDetailOut])
def get_admin_course(
    course_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    course = db.scalars(
        select(Course).where(Course.id == course_id).options(*_course_query_options())
    ).unique().first()
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    return APIResponse(data=serialize_course_detail(course, public_only=False))


@router.get("/{slug}", response_model=APIResponse[CourseDetailOut])
def get_public_course(slug: str, db: Session = Depends(get_db)):
    cache_key = f"pub:{slug}"
    hit, cached = public_cache.get("course", cache_key)
    if hit:
        return cached
    course = (
        db.scalars(
            select(Course)
            .where(Course.slug == slug, Course.status == PublicationStatus.PUBLISHED.value)
            .options(*_course_query_options())
        )
        .unique()
        .first()
    )
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    response = APIResponse(data=serialize_course_detail(course, public_only=True))
    public_cache.set("course", cache_key, response, ttl_seconds=60.0)
    return response


@router.get("/{course_id}/chapters", response_model=APIResponse[list[ChapterOut]])
def list_public_course_chapters(course_id: uuid.UUID, db: Session = Depends(get_db)):
    course = db.get(Course, course_id)
    if not course or course.status != PublicationStatus.PUBLISHED.value:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    chapters = (
        db.scalars(
            select(Chapter)
            .where(
                Chapter.course_id == course_id,
                Chapter.status == PublicationStatus.PUBLISHED.value,
            )
            .options(selectinload(Chapter.lessons))
            .order_by(Chapter.position.asc(), Chapter.created_at.asc())
        )
        .unique()
        .all()
    )
    return APIResponse(
        data=[serialize_chapter(ch, include_lessons=True, public_only=True) for ch in chapters]
    )


@router.post("", response_model=APIResponse[CourseDetailOut], status_code=status.HTTP_201_CREATED)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    if payload.slug and payload.slug.strip():
        slug = sanitize_slug(payload.slug, payload.title)
        if db.scalar(select(Course).where(Course.slug == slug)):
            raise AppError(
                f"A course with slug '{slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
    else:
        slug = generate_unique_slug(
            payload.title,
            lambda s: db.scalar(select(Course.id).where(Course.slug == s)) is not None,
            fallback_prefix="course",
        )
    if payload.category_id and not db.get(Category, payload.category_id):
        raise AppError(
            "Selected category does not exist.",
            status_code=status.HTTP_404_NOT_FOUND,
            code="CATEGORY_NOT_FOUND",
        )

    course = Course(
        title=strip_control_chars(payload.title),
        slug=slug,
        description=strip_control_chars(payload.description),
        category_id=payload.category_id,
        difficulty=payload.difficulty.value if payload.difficulty else None,
        status=payload.status.value,
        is_featured=payload.is_featured,
    )
    db.add(course)
    db.commit()
    course = db.scalars(
        select(Course).where(Course.id == course.id).options(*_course_query_options())
    ).unique().first()
    logger.info("Admin %s created course %s", admin.id, course.id)
    notify_content_updated([["courses"], ["course"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_course_detail(course, public_only=False))


@router.put("/{course_id}", response_model=APIResponse[CourseDetailOut])
def update_course(
    course_id: uuid.UUID,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    course = db.get(Course, course_id)
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    fields_set = payload.model_fields_set
    if "title" in fields_set and payload.title is not None:
        cleaned = strip_control_chars(payload.title)
        if not cleaned:
            raise AppError("Publication title cannot be blank.", status_code=422, code="VALIDATION_ERROR")
        course.title = cleaned
    if "slug" in fields_set and payload.slug is not None:
        new_slug = sanitize_slug(payload.slug, course.title)
        if db.scalar(select(Course).where(Course.slug == new_slug, Course.id != course_id)):
            raise AppError(
                f"A course with slug '{new_slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
        course.slug = new_slug
    if "description" in fields_set and payload.description is not None:
        course.description = strip_control_chars(payload.description)
    if "category_id" in fields_set:
        if payload.category_id is not None and not db.get(Category, payload.category_id):
            raise AppError("Selected category does not exist.", status_code=404, code="NOT_FOUND")
        course.category_id = payload.category_id
    if "difficulty" in fields_set:
        course.difficulty = payload.difficulty.value if payload.difficulty else None
    if "status" in fields_set and payload.status is not None:
        course.status = payload.status.value
    if "is_featured" in fields_set and payload.is_featured is not None:
        course.is_featured = payload.is_featured

    db.commit()
    course = db.scalars(
        select(Course).where(Course.id == course.id).options(*_course_query_options())
    ).unique().first()
    logger.info("Admin %s updated course %s", admin.id, course.id)
    notify_content_updated([["courses"], ["course"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_course_detail(course, public_only=False))


@router.get("/{course_id}/thumbnail")
def get_course_thumbnail(course_id: uuid.UUID, db: Session = Depends(get_db)):
    course = db.scalar(
        select(Course)
        .where(Course.id == course_id)
        .options(undefer(Course.thumbnail_data))
    )
    if course is None:
        raise AppError("Publication thumbnail not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    if course.thumbnail_data and course.thumbnail_mime:
        return Response(
            content=course.thumbnail_data,
            media_type=course.thumbnail_mime,
            headers={
                "Cache-Control": "public, max-age=3600",
                "X-Content-Type-Options": "nosniff",
            },
        )

    if course.thumbnail_key and settings.r2_configured:
        url = get_storage_service().get_public_image_url(course.thumbnail_key)
        if url:
            return RedirectResponse(url=url, status_code=status.HTTP_302_FOUND)

    raise AppError("Publication thumbnail not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")


@router.post("/{course_id}/thumbnail", response_model=APIResponse[CourseSummaryOut])
@limiter.limit(settings.rate_limit_upload)
async def upload_course_thumbnail(
    request: Request,
    course_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    course = db.get(Course, course_id)
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    data = await file.read()
    _, mime_type, ext = validate_image_bytes(
        data, file.filename, file.content_type, settings.max_image_size_bytes
    )
    old_key = course.thumbnail_key

    if settings.r2_configured:
        object_key = generate_object_key("courses/thumbnails", ext)
        get_storage_service().upload_bytes(object_key, data, mime_type)

        try:
            course.thumbnail_key = object_key
            course.thumbnail_data = None
            course.thumbnail_mime = None
            course.updated_at = utcnow()
            db.commit()
        except Exception:
            db.rollback()
            safe_delete_object(db, object_key, "course_thumbnail_db_failure")
            raise

        if old_key and old_key != object_key:
            safe_delete_object(db, old_key, "course_thumbnail_replaced")
    else:
        course.thumbnail_data = data
        course.thumbnail_mime = mime_type
        course.thumbnail_key = None
        course.updated_at = utcnow()
        db.commit()

    course = db.scalars(
        select(Course).where(Course.id == course.id).options(*_course_query_options())
    ).unique().first()
    logger.info("Admin %s uploaded thumbnail for course %s", admin.id, course.id)
    notify_content_updated([["courses"], ["course"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_course_summary(course, public_only=False))


@router.delete("/{course_id}/thumbnail", response_model=APIResponse[CourseSummaryOut])
def delete_course_thumbnail(
    course_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    course = db.get(Course, course_id)
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    old_key = course.thumbnail_key
    course.thumbnail_data = None
    course.thumbnail_mime = None
    course.thumbnail_key = None
    course.updated_at = utcnow()
    db.commit()

    if old_key and settings.r2_configured:
        safe_delete_object(db, old_key, "course_thumbnail_deleted")

    course = db.scalars(
        select(Course).where(Course.id == course.id).options(*_course_query_options())
    ).unique().first()
    logger.info("Admin %s removed thumbnail for course %s", admin.id, course.id)
    notify_content_updated([["courses"], ["course"], ["lessons"], ["lesson"], ["dashboard"]])
    return APIResponse(data=serialize_course_summary(course, public_only=False))


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(
    course_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    course = db.scalars(
        select(Course)
        .where(Course.id == course_id)
        .options(selectinload(Course.chapters).selectinload(Chapter.lessons))
    ).unique().first()
    if not course:
        raise AppError("Publication not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    keys_to_delete: list[str] = []
    if settings.r2_configured:
        if course.thumbnail_key:
            keys_to_delete.append(course.thumbnail_key)
        for ch in course.chapters:
            for les in ch.lessons:
                if les.thumbnail_key:
                    keys_to_delete.append(les.thumbnail_key)

    db.delete(course)
    db.commit()

    for key in keys_to_delete:
        safe_delete_object(db, key, "course_deleted")

    logger.info("Admin %s deleted course %s", admin.id, course_id)
    notify_content_updated([["courses"], ["course"], ["lessons"], ["lesson"], ["dashboard"]])
    return Response(status_code=status.HTTP_204_NO_CONTENT)
