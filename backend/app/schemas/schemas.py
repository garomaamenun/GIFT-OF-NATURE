from datetime import datetime
import re
from typing import Any, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.entities import DifficultyLevel, PublicationStatus
from app.services.validators import strip_control_chars

T = TypeVar("T")


class APIResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T


class PaginationMeta(BaseModel):
    page: int
    limit: int
    total: int
    total_pages: int


class PaginatedResponse(BaseModel, Generic[T]):
    success: bool = True
    data: list[T]
    meta: PaginationMeta


# --- Auth ---
class LoginRequest(BaseModel):
    username_or_email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=255)


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    username: str
    email: EmailStr
    is_active: bool
    must_change_credentials: bool = False
    created_at: datetime


class UpdateCredentialsRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=255)
    new_username: str | None = Field(default=None, min_length=3, max_length=80)
    new_email: EmailStr | None = None
    new_password: str | None = Field(default=None, min_length=10, max_length=255)

    @field_validator("new_username")
    @classmethod
    def clean_username(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = strip_control_chars(v)
        if len(cleaned) < 3:
            raise ValueError("Username must be at least 3 characters long.")
        if not re.match(r"^[A-Za-z0-9._-]+$", cleaned):
            raise ValueError(
                "Username may only contain letters, numbers, dots, underscores, and hyphens."
            )
        return cleaned

    @field_validator("new_email")
    @classmethod
    def normalize_email(cls, v: EmailStr | None) -> str | None:
        if v is None:
            return None
        return str(v).strip().lower()

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not v.strip() or len(v) < 10:
            raise ValueError("New password must be at least 10 characters long.")
        return v


class AuthTokenResponse(BaseModel):
    admin: AdminOut
    token_type: str = "bearer"
    expires_in: int


# --- Categories ---
class CategoryBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=140)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = strip_control_chars(v)
        if not cleaned:
            raise ValueError("Category name cannot be blank.")
        return cleaned


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=140)
    description: str | None = Field(default=None, max_length=1000)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    slug: str
    description: str | None
    course_count: int = 0
    material_count: int = 0
    created_at: datetime
    updated_at: datetime


class CategoryBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    slug: str


# --- Materials ---
class MaterialUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=220)
    description: str | None = Field(default=None, max_length=3000)
    status: PublicationStatus | None = None
    course_id: UUID | None = None
    chapter_id: UUID | None = None
    lesson_id: UUID | None = None
    category_id: UUID | None = None


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    title: str
    description: str | None
    original_filename: str
    file_size: int
    mime_type: str
    status: str
    course_id: UUID | None
    chapter_id: UUID | None
    lesson_id: UUID | None
    category_id: UUID | None
    category: CategoryBrief | None = None
    course_title: str | None = None
    course_slug: str | None = None
    lesson_title: str | None = None
    lesson_slug: str | None = None
    created_at: datetime
    updated_at: datetime


class MaterialDownloadOut(BaseModel):
    id: UUID
    title: str
    original_filename: str
    mime_type: str
    url: str
    disposition: str
    expires_in: int | None = None


# --- Lessons ---
class LessonCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str = Field(default="", max_length=10000)
    youtube_url: str | None = Field(default=None, max_length=500)
    objectives: list[str] = Field(default_factory=list, max_length=30)
    duration_seconds: int | None = Field(default=None, ge=0, le=86400)
    position: int = Field(default=0, ge=0, le=10000)
    status: PublicationStatus = PublicationStatus.DRAFT

    @field_validator("objectives")
    @classmethod
    def clean_objectives(cls, values: list[str]) -> list[str]:
        return [strip_control_chars(v) for v in values if v and strip_control_chars(v)]


class LessonUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=10000)
    youtube_url: str | None = Field(default=None, max_length=500)
    objectives: list[str] | None = Field(default=None, max_length=30)
    duration_seconds: int | None = Field(default=None, ge=0, le=86400)
    position: int | None = Field(default=None, ge=0, le=10000)
    status: PublicationStatus | None = None
    chapter_id: UUID | None = None

    @field_validator("objectives")
    @classmethod
    def clean_objectives(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        return [strip_control_chars(v) for v in values if v and strip_control_chars(v)]


class LessonNavRef(BaseModel):
    id: UUID
    title: str
    slug: str


class LessonSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    chapter_id: UUID
    title: str
    slug: str
    description: str
    youtube_video_id: str | None = None
    thumbnail_url: str | None = None
    objectives: list[str]
    duration_seconds: int | None
    position: int
    status: str
    course_title: str | None = None
    course_slug: str | None = None
    chapter_title: str | None = None
    chapter_slug: str | None = None
    created_at: datetime
    updated_at: datetime


class ChapterOutlineLesson(BaseModel):
    id: UUID
    title: str
    slug: str
    position: int
    duration_seconds: int | None
    status: str


class ChapterOutlineOut(BaseModel):
    id: UUID
    title: str
    slug: str
    position: int
    status: str
    lessons: list[ChapterOutlineLesson] = Field(default_factory=list)


class LessonDetailOut(BaseModel):
    id: UUID
    title: str
    slug: str
    description: str
    youtube_video_id: str | None = None
    thumbnail_url: str | None = None
    objectives: list[str]
    duration_seconds: int | None
    position: int
    status: str
    course: dict[str, Any]
    chapter: dict[str, Any]
    materials: list[MaterialOut] = Field(default_factory=list)
    outline: list[ChapterOutlineOut] = Field(default_factory=list)
    previous_lesson: LessonNavRef | None = None
    next_lesson: LessonNavRef | None = None
    created_at: datetime
    updated_at: datetime


# --- Chapters ---
class ChapterCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=10000)
    position: int = Field(default=0, ge=0, le=10000)
    status: PublicationStatus = PublicationStatus.DRAFT


class ChapterUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=10000)
    position: int | None = Field(default=None, ge=0, le=10000)
    status: PublicationStatus | None = None


class ChapterReorderRequest(BaseModel):
    chapter_ids: list[UUID] = Field(min_length=1)


class ChapterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    course_id: UUID
    title: str
    slug: str
    description: str | None
    position: int
    status: str
    lessons: list[LessonSummaryOut] = Field(default_factory=list)
    lesson_count: int = 0
    created_at: datetime
    updated_at: datetime


# --- Courses ---
class CourseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str = Field(default="", max_length=10000)
    category_id: UUID | None = None
    difficulty: DifficultyLevel | None = None
    status: PublicationStatus = PublicationStatus.DRAFT
    is_featured: bool = False


class CourseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=10000)
    category_id: UUID | None = None
    difficulty: DifficultyLevel | None = None
    status: PublicationStatus | None = None
    is_featured: bool | None = None


class CourseSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    category_id: UUID | None
    category: CategoryBrief | None = None
    title: str
    slug: str
    description: str
    thumbnail_url: str | None = None
    difficulty: str | None
    status: str
    is_featured: bool
    chapter_count: int = 0
    lesson_count: int = 0
    material_count: int = 0
    created_at: datetime
    updated_at: datetime


class CourseDetailOut(CourseSummaryOut):
    chapters: list[ChapterOut] = Field(default_factory=list)
    materials: list[MaterialOut] = Field(default_factory=list)


# --- Portfolio ---
class EducationItem(BaseModel):
    institution: str = Field(max_length=200)
    degree: str = Field(max_length=200)
    field: str | None = Field(default=None, max_length=200)
    period: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=1000)


class ExperienceItem(BaseModel):
    role: str = Field(max_length=200)
    organization: str = Field(max_length=200)
    period: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=1500)


class AchievementItem(BaseModel):
    title: str = Field(max_length=200)
    issuer: str | None = Field(default=None, max_length=200)
    year: str | None = Field(default=None, max_length=30)
    description: str | None = Field(default=None, max_length=1000)


from urllib.parse import urlparse


class SocialLinks(BaseModel):
    youtube: str | None = Field(default=None, max_length=500)
    tiktok: str | None = Field(default=None, max_length=500)
    telegram: str | None = Field(default=None, max_length=500)
    facebook: str | None = Field(default=None, max_length=500)
    phone: str | None = Field(default=None, max_length=40)

    @field_validator("youtube", "tiktok", "telegram", "facebook", mode="before")
    @classmethod
    def validate_social_url(cls, v: Any) -> str | None:
        if v is None:
            return None
        if not isinstance(v, str):
            raise ValueError("Social link must be a URL string.")
        cleaned = strip_control_chars(v)
        if not cleaned:
            return None
        parsed = urlparse(cleaned)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("Social link must be a valid http:// or https:// URL.")
        return cleaned

    @field_validator("phone", mode="before")
    @classmethod
    def validate_phone(cls, v: Any) -> str | None:
        if v is None:
            return None
        if not isinstance(v, str):
            raise ValueError("Phone number must be a string.")
        cleaned = strip_control_chars(v).strip()
        if not cleaned:
            return None
        if len(cleaned) > 40:
            raise ValueError("Phone number is too long.")
        return cleaned


class PortfolioUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=150)
    headline: str | None = Field(default=None, max_length=250)
    biography: str | None = Field(default=None, max_length=10000)
    email: EmailStr | None = None
    location: str | None = Field(default=None, max_length=150)
    site_title: str | None = Field(default=None, max_length=120)
    site_tagline: str | None = Field(default=None, max_length=255)
    education: list[EducationItem] | None = None
    skills: list[str] | None = None
    experience: list[ExperienceItem] | None = None
    achievements: list[AchievementItem] | None = None
    social_links: SocialLinks | None = None
    public_fields: dict[str, bool] | None = None


class PortfolioOut(BaseModel):
    id: UUID | None = None
    full_name: str = ""
    headline: str = ""
    biography: str = ""
    profile_image_url: str | None = None
    email: str | None = None
    location: str | None = None
    site_title: str = "EduPortfolio"
    site_tagline: str = "Structured publications, video stories, and open study materials."
    education: list[dict[str, Any]] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    experience: list[dict[str, Any]] = Field(default_factory=list)
    achievements: list[dict[str, Any]] = Field(default_factory=list)
    social_links: dict[str, Any] = Field(default_factory=dict)
    public_fields: dict[str, bool] = Field(default_factory=dict)
    updated_at: datetime | None = None


# --- Contact ---
class ContactCreate(BaseModel):
    sender_name: str = Field(min_length=1, max_length=120)
    sender_email: EmailStr
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=5, max_length=5000)
    website: str | None = Field(default=None, max_length=100)  # honeypot anti-spam field

    @field_validator("sender_name", "subject", "message")
    @classmethod
    def sanitize_fields(cls, v: str) -> str:
        cleaned = strip_control_chars(v)
        if not cleaned:
            raise ValueError("This field cannot be blank.")
        return cleaned


class ContactMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    sender_name: str
    sender_email: str
    subject: str
    message: str
    is_read: bool
    created_at: datetime


class ContactMessagePatch(BaseModel):
    is_read: bool


# --- Dashboard ---
class DashboardStatsOut(BaseModel):
    courses_total: int
    courses_published: int
    chapters_total: int
    lessons_total: int
    lessons_published: int
    materials_total: int
    materials_published: int
    categories_total: int
    messages_total: int
    messages_unread: int
    pending_cleanup_tasks: int


class RecentContentItem(BaseModel):
    id: UUID
    type: str
    title: str
    slug: str | None = None
    status: str
    updated_at: datetime
