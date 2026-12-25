"""PLACEHOLDER MODULE — Study Materials (PDF) API.

Temporarily unmounted in app/api/v1/router.py while Cloudflare R2 is configured
as a placeholder. Uncomment `materials` in router.py and add R2_* variables
in backend/.env to re-enable PDF upload, signed URL view/download, and cleanup.
"""

import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import PaginationParams, build_pagination_meta, get_current_admin
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.core.rate_limit import limiter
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
    MaterialDownloadOut,
    MaterialOut,
    MaterialUpdate,
    PaginatedResponse,
)
from app.services.serializers import serialize_material
from app.services.storage import get_storage_service, safe_delete_object
from app.services.validators import (
    generate_object_key,
    strip_control_chars,
    validate_pdf_bytes,
)

router = APIRouter(prefix="/materials", tags=["Materials"])
logger = get_logger("app.materials")
settings = get_settings()


def _material_options():
    return (
        joinedload(Material.category),
        joinedload(Material.course),
        joinedload(Material.lesson),
    )


def _is_material_publicly_accessible(mat: Material) -> bool:
    if mat.status != PublicationStatus.PUBLISHED.value:
        return False
    if mat.course is not None and mat.course.status != PublicationStatus.PUBLISHED.value:
        return False
    if mat.lesson is not None and mat.lesson.status != PublicationStatus.PUBLISHED.value:
        return False
    return True


def _parse_optional_uuid(value: str | None, field_name: str) -> uuid.UUID | None:
    if value is None or value.strip() == "":
        return None
    try:
        return uuid.UUID(value.strip())
    except ValueError as exc:
        raise AppError(
            f"Invalid UUID for {field_name}.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
        ) from exc


@router.get("", response_model=PaginatedResponse[MaterialOut])
def list_public_materials(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, description="Category slug"),
    course: str | None = Query(default=None, description="Course slug"),
    db: Session = Depends(get_db),
):
    stmt = select(Material).where(Material.status == PublicationStatus.PUBLISHED.value)
    count_stmt = select(func.count(Material.id)).where(
        Material.status == PublicationStatus.PUBLISHED.value
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(
            Material.title.ilike(term),
            Material.description.ilike(term),
            Material.original_filename.ilike(term),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    if category and category.strip():
        stmt = stmt.join(Material.category).where(Category.slug == category.strip())
        count_stmt = count_stmt.join(Material.category).where(Category.slug == category.strip())

    if course and course.strip():
        stmt = stmt.join(Material.course).where(
            Course.slug == course.strip(),
            Course.status == PublicationStatus.PUBLISHED.value,
        )
        count_stmt = count_stmt.join(Material.course).where(
            Course.slug == course.strip(),
            Course.status == PublicationStatus.PUBLISHED.value,
        )

    total = db.scalar(count_stmt) or 0
    materials = (
        db.scalars(
            stmt.options(*_material_options())
            .order_by(Material.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    visible = [m for m in materials if _is_material_publicly_accessible(m)]
    return PaginatedResponse(
        data=[serialize_material(m) for m in visible],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )


@router.get("/admin/all", response_model=PaginatedResponse[MaterialOut])
def list_admin_materials(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    stmt = select(Material)
    count_stmt = select(func.count(Material.id))
    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(Material.title.ilike(term), Material.original_filename.ilike(term))
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if status_filter and status_filter.strip():
        stmt = stmt.where(Material.status == status_filter.strip().lower())
        count_stmt = count_stmt.where(Material.status == status_filter.strip().lower())

    total = db.scalar(count_stmt) or 0
    materials = (
        db.scalars(
            stmt.options(*_material_options())
            .order_by(Material.updated_at.desc())
            .offset(pagination.offset)
            .limit(pagination.limit)
        )
        .unique()
        .all()
    )
    return PaginatedResponse(
        data=[serialize_material(m) for m in materials],
        meta=build_pagination_meta(total, pagination.page, pagination.limit),
    )


@router.get("/{material_id}", response_model=APIResponse[MaterialOut])
def get_public_material(material_id: uuid.UUID, db: Session = Depends(get_db)):
    mat = db.scalars(
        select(Material).where(Material.id == material_id).options(*_material_options())
    ).unique().first()
    if not mat or not _is_material_publicly_accessible(mat):
        raise AppError("Material not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    return APIResponse(data=serialize_material(mat))


@router.get("/{material_id}/download")
def download_public_material(
    material_id: uuid.UUID,
    mode: str = Query(default="attachment", pattern="^(inline|attachment)$"),
    redirect: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    mat = db.scalars(
        select(Material).where(Material.id == material_id).options(*_material_options())
    ).unique().first()
    if not mat or not _is_material_publicly_accessible(mat):
        raise AppError("Material not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    storage = get_storage_service()
    signed_url = storage.get_access_url(
        mat.file_key,
        filename=mat.original_filename,
        inline=(mode == "inline"),
        expires_in=settings.r2_signed_url_expire_seconds,
    )
    if redirect:
        return RedirectResponse(url=signed_url, status_code=status.HTTP_302_FOUND)

    return APIResponse(
        data=MaterialDownloadOut(
            id=mat.id,
            title=mat.title,
            original_filename=mat.original_filename,
            mime_type=mat.mime_type,
            url=signed_url,
            disposition=mode,
            expires_in=settings.r2_signed_url_expire_seconds,
        )
    )


@router.post("/upload", response_model=APIResponse[MaterialOut], status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_upload)
async def upload_material(
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(..., min_length=1, max_length=220),
    description: str | None = Form(default=None, max_length=3000),
    material_status: PublicationStatus = Form(default=PublicationStatus.DRAFT, alias="status"),
    course_id: str | None = Form(default=None),
    chapter_id: str | None = Form(default=None),
    lesson_id: str | None = Form(default=None),
    category_id: str | None = Form(default=None),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    parsed_course_id = _parse_optional_uuid(course_id, "course_id")
    parsed_chapter_id = _parse_optional_uuid(chapter_id, "chapter_id")
    parsed_lesson_id = _parse_optional_uuid(lesson_id, "lesson_id")
    parsed_category_id = _parse_optional_uuid(category_id, "category_id")

    if parsed_course_id and not db.get(Course, parsed_course_id):
        raise AppError("Publication not found.", status_code=404, code="NOT_FOUND")
    if parsed_chapter_id and not db.get(Chapter, parsed_chapter_id):
        raise AppError("Section not found.", status_code=404, code="NOT_FOUND")
    if parsed_lesson_id and not db.get(Lesson, parsed_lesson_id):
        raise AppError("Story not found.", status_code=404, code="NOT_FOUND")
    if parsed_category_id and not db.get(Category, parsed_category_id):
        raise AppError("Category not found.", status_code=404, code="NOT_FOUND")

    data = await file.read()
    safe_name, mime_type = validate_pdf_bytes(
        data, file.filename, file.content_type, settings.max_pdf_size_bytes
    )

    object_key = generate_object_key("materials/pdfs", ".pdf")
    storage = get_storage_service()
    storage.upload_bytes(object_key, data, mime_type)

    cleaned_title = strip_control_chars(title)
    if not cleaned_title:
        safe_delete_object(db, object_key, "empty_material_title")
        raise AppError("Material title cannot be blank.", status_code=422, code="VALIDATION_ERROR")

    mat = Material(
        title=cleaned_title,
        description=strip_control_chars(description) if description else None,
        file_key=object_key,
        original_filename=safe_name,
        file_size=len(data),
        mime_type=mime_type,
        status=material_status.value,
        course_id=parsed_course_id,
        chapter_id=parsed_chapter_id,
        lesson_id=parsed_lesson_id,
        category_id=parsed_category_id,
    )
    try:
        db.add(mat)
        db.commit()
    except Exception:
        db.rollback()
        safe_delete_object(db, object_key, "material_db_insert_failed")
        raise

    mat = db.scalars(
        select(Material).where(Material.id == mat.id).options(*_material_options())
    ).unique().first()
    logger.info("Admin %s uploaded material %s (%d bytes)", admin.id, mat.id, len(data))
    return APIResponse(data=serialize_material(mat))


@router.put("/{material_id}", response_model=APIResponse[MaterialOut])
def update_material(
    material_id: uuid.UUID,
    payload: MaterialUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    mat = db.get(Material, material_id)
    if not mat:
        raise AppError("Material not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        cleaned = strip_control_chars(payload.title)
        if not cleaned:
            raise AppError("Title cannot be blank.", status_code=422, code="VALIDATION_ERROR")
        mat.title = cleaned
    if "description" in fields:
        mat.description = strip_control_chars(payload.description) if payload.description else None
    if "status" in fields and payload.status is not None:
        mat.status = payload.status.value
    if "course_id" in fields:
        if payload.course_id and not db.get(Course, payload.course_id):
            raise AppError("Publication not found.", status_code=404, code="NOT_FOUND")
        mat.course_id = payload.course_id
    if "chapter_id" in fields:
        if payload.chapter_id and not db.get(Chapter, payload.chapter_id):
            raise AppError("Section not found.", status_code=404, code="NOT_FOUND")
        mat.chapter_id = payload.chapter_id
    if "lesson_id" in fields:
        if payload.lesson_id and not db.get(Lesson, payload.lesson_id):
            raise AppError("Story not found.", status_code=404, code="NOT_FOUND")
        mat.lesson_id = payload.lesson_id
    if "category_id" in fields:
        if payload.category_id and not db.get(Category, payload.category_id):
            raise AppError("Category not found.", status_code=404, code="NOT_FOUND")
        mat.category_id = payload.category_id

    db.commit()
    mat = db.scalars(
        select(Material).where(Material.id == material_id).options(*_material_options())
    ).unique().first()
    logger.info("Admin %s updated material %s", admin.id, material_id)
    return APIResponse(data=serialize_material(mat))


@router.delete("/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_material(
    material_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    mat = db.get(Material, material_id)
    if not mat:
        raise AppError("Material not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    key = mat.file_key
    db.delete(mat)
    db.commit()
    safe_delete_object(db, key, "material_deleted")
    logger.info("Admin %s deleted material %s", admin.id, material_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
