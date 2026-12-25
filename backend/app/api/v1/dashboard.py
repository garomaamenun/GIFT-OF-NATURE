from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, literal, select, union_all
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.entities import (
    Admin,
    Category,
    Chapter,
    ContactMessage,
    Course,
    Lesson,
    Material,
    PublicationStatus,
    StorageCleanupTask,
)
from app.schemas.schemas import (
    APIResponse,
    ContactMessageOut,
    DashboardStatsOut,
    RecentContentItem,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=APIResponse[DashboardStatsOut])
def get_dashboard_stats(
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    pub = PublicationStatus.PUBLISHED.value
    # Single round-trip scalar subquery aggregation instead of 10 sequential queries
    row = db.execute(
        select(
            select(func.count(Course.id)).scalar_subquery().label("courses_total"),
            select(func.count(Course.id))
            .where(Course.status == pub)
            .scalar_subquery()
            .label("courses_published"),
            select(func.count(Chapter.id)).scalar_subquery().label("chapters_total"),
            select(func.count(Lesson.id)).scalar_subquery().label("lessons_total"),
            select(func.count(Lesson.id))
            .where(Lesson.status == pub)
            .scalar_subquery()
            .label("lessons_published"),
            select(func.count(Material.id)).scalar_subquery().label("materials_total"),
            select(func.count(Material.id))
            .where(Material.status == pub)
            .scalar_subquery()
            .label("materials_published"),
            select(func.count(Category.id)).scalar_subquery().label("categories_total"),
            select(func.count(ContactMessage.id)).scalar_subquery().label("messages_total"),
            select(func.count(ContactMessage.id))
            .where(ContactMessage.is_read.is_(False))
            .scalar_subquery()
            .label("messages_unread"),
            select(func.count(StorageCleanupTask.id))
            .scalar_subquery()
            .label("pending_cleanup_tasks"),
        )
    ).one()
    stats = DashboardStatsOut(
        courses_total=int(row.courses_total or 0),
        courses_published=int(row.courses_published or 0),
        chapters_total=int(row.chapters_total or 0),
        lessons_total=int(row.lessons_total or 0),
        lessons_published=int(row.lessons_published or 0),
        materials_total=int(row.materials_total or 0),
        materials_published=int(row.materials_published or 0),
        categories_total=int(row.categories_total or 0),
        messages_total=int(row.messages_total or 0),
        messages_unread=int(row.messages_unread or 0),
        pending_cleanup_tasks=int(row.pending_cleanup_tasks or 0),
    )
    return APIResponse(data=stats)


@router.get("/recent-content", response_model=APIResponse[list[RecentContentItem]])
def get_recent_content(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    courses_q = select(
        Course.id.label("id"),
        literal("course").label("type"),
        Course.title.label("title"),
        Course.slug.label("slug"),
        Course.status.label("status"),
        Course.updated_at.label("updated_at"),
    )
    lessons_q = select(
        Lesson.id.label("id"),
        literal("lesson").label("type"),
        Lesson.title.label("title"),
        Lesson.slug.label("slug"),
        Lesson.status.label("status"),
        Lesson.updated_at.label("updated_at"),
    )
    materials_q = select(
        Material.id.label("id"),
        literal("material").label("type"),
        Material.title.label("title"),
        literal(None).label("slug"),
        Material.status.label("status"),
        Material.updated_at.label("updated_at"),
    )
    combined = union_all(courses_q, lessons_q, materials_q).subquery()
    rows = db.execute(
        select(
            combined.c.id,
            combined.c.type,
            combined.c.title,
            combined.c.slug,
            combined.c.status,
            combined.c.updated_at,
        )
        .order_by(combined.c.updated_at.desc())
        .limit(limit)
    ).all()
    items = [
        RecentContentItem(
            id=r.id,
            type=r.type,
            title=r.title,
            slug=r.slug,
            status=r.status,
            updated_at=r.updated_at,
        )
        for r in rows
    ]
    return APIResponse(data=items)


@router.get("/recent-messages", response_model=APIResponse[list[ContactMessageOut]])
def get_recent_messages(
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    msgs = db.scalars(
        select(ContactMessage).order_by(ContactMessage.created_at.desc()).limit(limit)
    ).all()
    return APIResponse(data=[ContactMessageOut.model_validate(m) for m in msgs])
