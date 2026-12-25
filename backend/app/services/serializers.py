"""Serializers converting SQLAlchemy ORM models into API response schemas."""

from app.core.config import get_settings
from app.models.entities import (
    Category,
    Chapter,
    Course,
    Lesson,
    Material,
    Portfolio,
    PublicationStatus,
)
from app.schemas.schemas import (
    CategoryBrief,
    CategoryOut,
    ChapterOut,
    CourseDetailOut,
    CourseSummaryOut,
    LessonSummaryOut,
    MaterialOut,
    PortfolioOut,
)
from app.services.storage import get_storage_service

ALLOWED_SOCIAL_LINKS = ("youtube", "tiktok", "telegram", "facebook", "phone")


def youtube_thumbnail_url(video_id: str) -> str:
    return f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"


def serialize_category(
    cat: Category, *, course_count: int = 0, material_count: int = 0
) -> CategoryOut:
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        slug=cat.slug,
        description=cat.description,
        course_count=course_count,
        material_count=material_count,
        created_at=cat.created_at,
        updated_at=cat.updated_at,
    )


def serialize_material(mat: Material) -> MaterialOut:
    cat_brief = (
        CategoryBrief(id=mat.category.id, name=mat.category.name, slug=mat.category.slug)
        if mat.category
        else None
    )
    return MaterialOut(
        id=mat.id,
        title=mat.title,
        description=mat.description,
        original_filename=mat.original_filename,
        file_size=mat.file_size,
        mime_type=mat.mime_type,
        status=mat.status,
        course_id=mat.course_id,
        chapter_id=mat.chapter_id,
        lesson_id=mat.lesson_id,
        category_id=mat.category_id,
        category=cat_brief,
        course_title=mat.course.title if mat.course else None,
        course_slug=mat.course.slug if mat.course else None,
        lesson_title=mat.lesson.title if mat.lesson else None,
        lesson_slug=mat.lesson.slug if mat.lesson else None,
        created_at=mat.created_at,
        updated_at=mat.updated_at,
    )


def serialize_lesson_summary(lesson: Lesson) -> LessonSummaryOut:
    # PLACEHOLDER: Custom R2 lesson thumbnail lookup disabled while Cloudflare R2 is a placeholder.
    # storage = get_storage_service()
    # thumb = storage.get_public_image_url(lesson.thumbnail_key) or youtube_thumbnail_url(
    #     lesson.youtube_video_id
    # )
    thumb = youtube_thumbnail_url(lesson.youtube_video_id) if lesson.youtube_video_id else None
    chapter = lesson.chapter
    course = chapter.course if chapter else None
    return LessonSummaryOut(
        id=lesson.id,
        chapter_id=lesson.chapter_id,
        title=lesson.title,
        slug=lesson.slug,
        description=lesson.description,
        youtube_video_id=lesson.youtube_video_id,
        thumbnail_url=thumb,
        objectives=list(lesson.objectives or []),
        duration_seconds=lesson.duration_seconds,
        position=lesson.position,
        status=lesson.status,
        course_title=course.title if course else None,
        course_slug=course.slug if course else None,
        chapter_title=chapter.title if chapter else None,
        chapter_slug=chapter.slug if chapter else None,
        created_at=lesson.created_at,
        updated_at=lesson.updated_at,
    )


def serialize_chapter(
    chapter: Chapter, *, include_lessons: bool = True, public_only: bool = False
) -> ChapterOut:
    lessons = chapter.lessons or []
    if public_only:
        lessons = [l for l in lessons if l.status == PublicationStatus.PUBLISHED.value]
    serialized_lessons = [serialize_lesson_summary(l) for l in lessons] if include_lessons else []
    return ChapterOut(
        id=chapter.id,
        course_id=chapter.course_id,
        title=chapter.title,
        slug=chapter.slug,
        description=chapter.description,
        position=chapter.position,
        status=chapter.status,
        lessons=serialized_lessons,
        lesson_count=len(lessons),
        created_at=chapter.created_at,
        updated_at=chapter.updated_at,
    )


def serialize_course_summary(course: Course, *, public_only: bool = False) -> CourseSummaryOut:
    settings = get_settings()
    thumbnail_url: str | None = None
    if course.thumbnail_mime:
        version = int(course.updated_at.timestamp() * 1000) if course.updated_at else 1
        thumbnail_url = f"{settings.api_v1_prefix}/courses/{course.id}/thumbnail?v={version}"
    elif course.thumbnail_key and settings.r2_configured:
        thumbnail_url = get_storage_service().get_public_image_url(course.thumbnail_key)
    chapters = course.chapters or []
    if public_only:
        chapters = [c for c in chapters if c.status == PublicationStatus.PUBLISHED.value]
        lesson_count = sum(
            len([l for l in (c.lessons or []) if l.status == PublicationStatus.PUBLISHED.value])
            for c in chapters
        )
        material_count = len(
            [m for m in (course.materials or []) if m.status == PublicationStatus.PUBLISHED.value]
        )
    else:
        lesson_count = sum(len(c.lessons or []) for c in chapters)
        material_count = len(course.materials or [])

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
        # thumbnail_url=storage.get_public_image_url(course.thumbnail_key),  # PLACEHOLDER: R2
        thumbnail_url=thumbnail_url,
        difficulty=course.difficulty,
        status=course.status,
        is_featured=course.is_featured,
        chapter_count=len(chapters),
        lesson_count=lesson_count,
        material_count=material_count,
        created_at=course.created_at,
        updated_at=course.updated_at,
    )


def serialize_course_detail(course: Course, *, public_only: bool = False) -> CourseDetailOut:
    summary = serialize_course_summary(course, public_only=public_only)
    chapters = course.chapters or []
    materials = course.materials or []
    if public_only:
        chapters = [c for c in chapters if c.status == PublicationStatus.PUBLISHED.value]
        materials = [m for m in materials if m.status == PublicationStatus.PUBLISHED.value]

    return CourseDetailOut(
        **summary.model_dump(),
        chapters=[
            serialize_chapter(c, include_lessons=True, public_only=public_only) for c in chapters
        ],
        materials=[serialize_material(m) for m in materials],
    )


def serialize_portfolio(portfolio: Portfolio | None, *, public_only: bool = True) -> PortfolioOut:
    if portfolio is None:
        return PortfolioOut()

    settings = get_settings()
    profile_image_url: str | None = None
    if portfolio.profile_image_mime:
        version = int(portfolio.updated_at.timestamp() * 1000) if portfolio.updated_at else 1
        profile_image_url = f"{settings.api_v1_prefix}/portfolio/image?v={version}"
    elif portfolio.profile_image_key and settings.r2_configured:
        profile_image_url = get_storage_service().get_public_image_url(portfolio.profile_image_key)

    fields = dict(portfolio.public_fields or {})

    def visible(name: str) -> bool:
        if not public_only:
            return True
        return bool(fields.get(name, True))

    raw_social = dict(portfolio.social_links or {})
    filtered_social = {
        key: str(raw_social[key]).strip()
        for key in ALLOWED_SOCIAL_LINKS
        if isinstance(raw_social.get(key), str) and raw_social[key].strip()
    }

    return PortfolioOut(
        id=portfolio.id,
        full_name=portfolio.full_name,
        headline=portfolio.headline,
        biography=portfolio.biography,
        profile_image_url=profile_image_url,
        email=portfolio.email if visible("email") else None,
        location=portfolio.location if visible("location") else None,
        site_title=portfolio.site_title,
        site_tagline=portfolio.site_tagline,
        education=list(portfolio.education or []) if visible("education") else [],
        skills=list(portfolio.skills or []) if visible("skills") else [],
        experience=list(portfolio.experience or []) if visible("experience") else [],
        achievements=list(portfolio.achievements or []) if visible("achievements") else [],
        social_links=filtered_social if visible("social_links") else {},
        public_fields=fields,
        updated_at=portfolio.updated_at,
    )
