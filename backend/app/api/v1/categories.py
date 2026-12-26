import uuid

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.cache import public_cache
from app.core.events import notify_content_updated
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.db.session import get_db
from app.models.entities import Admin, Category, Course, Material, PublicationStatus
from app.schemas.schemas import APIResponse, CategoryCreate, CategoryOut, CategoryUpdate
from app.services.serializers import serialize_category
from app.services.validators import generate_unique_slug, sanitize_slug, strip_control_chars

router = APIRouter(prefix="/categories", tags=["Categories"])
logger = get_logger("app.categories")


def _category_counts(db: Session, category_id: uuid.UUID, *, public_only: bool) -> tuple[int, int]:
    c_stmt = select(func.count(Course.id)).where(Course.category_id == category_id)
    m_stmt = select(func.count(Material.id)).where(Material.category_id == category_id)
    if public_only:
        c_stmt = c_stmt.where(Course.status == PublicationStatus.PUBLISHED.value)
        m_stmt = m_stmt.where(Material.status == PublicationStatus.PUBLISHED.value)
    return db.scalar(c_stmt) or 0, db.scalar(m_stmt) or 0


def _list_categories_with_counts(db: Session, *, public_only: bool) -> list[CategoryOut]:
    c_sub = select(
        Course.category_id.label("category_id"),
        func.count(Course.id).label("course_count"),
    )
    m_sub = select(
        Material.category_id.label("category_id"),
        func.count(Material.id).label("material_count"),
    )
    if public_only:
        c_sub = c_sub.where(Course.status == PublicationStatus.PUBLISHED.value)
        m_sub = m_sub.where(Material.status == PublicationStatus.PUBLISHED.value)
    c_sub = c_sub.group_by(Course.category_id).subquery()
    m_sub = m_sub.group_by(Material.category_id).subquery()

    rows = db.execute(
        select(
            Category,
            func.coalesce(c_sub.c.course_count, 0),
            func.coalesce(m_sub.c.material_count, 0),
        )
        .outerjoin(c_sub, c_sub.c.category_id == Category.id)
        .outerjoin(m_sub, m_sub.c.category_id == Category.id)
        .order_by(Category.name.asc())
    ).all()
    return [
        serialize_category(cat, course_count=int(c_cnt), material_count=int(m_cnt))
        for cat, c_cnt, m_cnt in rows
    ]


@router.get("", response_model=APIResponse[list[CategoryOut]])
def list_categories(db: Session = Depends(get_db)):
    hit, cached = public_cache.get("categories", "public:all")
    if hit:
        return cached
    response = APIResponse(data=_list_categories_with_counts(db, public_only=True))
    public_cache.set("categories", "public:all", response, ttl_seconds=60.0)
    return response


@router.get("/admin/all", response_model=APIResponse[list[CategoryOut]])
def admin_list_categories(
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    return APIResponse(data=_list_categories_with_counts(db, public_only=False))


@router.get("/{slug}", response_model=APIResponse[CategoryOut])
def get_category(slug: str, db: Session = Depends(get_db)):
    cat = db.scalar(select(Category).where(Category.slug == slug))
    if not cat:
        raise AppError("Category not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")
    c_cnt, m_cnt = _category_counts(db, cat.id, public_only=True)
    return APIResponse(data=serialize_category(cat, course_count=c_cnt, material_count=m_cnt))


@router.post("", response_model=APIResponse[CategoryOut], status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    if payload.slug and payload.slug.strip():
        slug = sanitize_slug(payload.slug, payload.name)
        if db.scalar(select(Category).where(Category.slug == slug)):
            raise AppError(
                f"A category with slug '{slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
    else:
        slug = generate_unique_slug(
            payload.name,
            lambda s: db.scalar(select(Category.id).where(Category.slug == s)) is not None,
            fallback_prefix="category",
        )
    cat = Category(
        name=strip_control_chars(payload.name),
        slug=slug,
        description=strip_control_chars(payload.description) if payload.description else None,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    logger.info("Admin %s created category %s", admin.id, cat.id)
    notify_content_updated([["categories"], ["courses"], ["course"], ["dashboard"]])
    return APIResponse(data=serialize_category(cat))


@router.put("/{category_id}", response_model=APIResponse[CategoryOut])
def update_category(
    category_id: uuid.UUID,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    cat = db.get(Category, category_id)
    if not cat:
        raise AppError("Category not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    if payload.name is not None:
        cleaned = strip_control_chars(payload.name)
        if not cleaned:
            raise AppError("Category name cannot be blank.", status_code=422, code="VALIDATION_ERROR")
        cat.name = cleaned
    if payload.slug is not None:
        new_slug = sanitize_slug(payload.slug, cat.name)
        existing = db.scalar(
            select(Category).where(Category.slug == new_slug, Category.id != category_id)
        )
        if existing:
            raise AppError(
                f"A category with slug '{new_slug}' already exists.",
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_SLUG",
            )
        cat.slug = new_slug
    if payload.description is not None:
        cat.description = strip_control_chars(payload.description) or None

    db.commit()
    db.refresh(cat)
    c_cnt, m_cnt = _category_counts(db, cat.id, public_only=False)
    logger.info("Admin %s updated category %s", admin.id, cat.id)
    notify_content_updated([["categories"], ["courses"], ["course"], ["dashboard"]])
    return APIResponse(data=serialize_category(cat, course_count=c_cnt, material_count=m_cnt))


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: uuid.UUID,
    reassign_to_id: uuid.UUID | None = Query(
        default=None,
        description="Optional category ID to reassign dependent courses and materials to before deletion.",
    ),
    unassign: bool = Query(
        default=False,
        description="When true, unassign dependent courses and materials (set category to null) before deletion.",
    ),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    cat = db.get(Category, category_id)
    if not cat:
        raise AppError("Category not found.", status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND")

    if reassign_to_id is not None and unassign:
        raise AppError(
            "Cannot specify both reassign_to_id and unassign=true.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_REASSIGN",
        )

    c_cnt, m_cnt = _category_counts(db, category_id, public_only=False)
    if c_cnt > 0 or m_cnt > 0:
        if reassign_to_id is not None:
            if reassign_to_id == category_id:
                raise AppError(
                    "Cannot reassign items to the same category being deleted.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                    code="INVALID_REASSIGN",
                )
            target = db.get(Category, reassign_to_id)
            if not target:
                raise AppError(
                    "Target reassignment category not found.",
                    status_code=status.HTTP_404_NOT_FOUND,
                    code="NOT_FOUND",
                )
            new_category_id = reassign_to_id
        elif unassign:
            new_category_id = None
        else:
            raise AppError(
                f"Cannot delete category while referenced by {c_cnt} publication(s) and {m_cnt} material(s). "
                "Reassign them first or provide reassign_to_id or unassign=true.",
                status_code=status.HTTP_409_CONFLICT,
                code="CATEGORY_IN_USE",
            )

        db.execute(
            update(Course).where(Course.category_id == category_id).values(category_id=new_category_id)
        )
        db.execute(
            update(Material)
            .where(Material.category_id == category_id)
            .values(category_id=new_category_id)
        )

    db.delete(cat)
    db.commit()
    logger.info("Admin %s deleted category %s", admin.id, category_id)
    notify_content_updated([["categories"], ["courses"], ["course"], ["dashboard"]])
    return Response(status_code=status.HTTP_204_NO_CONTENT)
