"""Utility validators for slugs, YouTube URLs, text sanitization, and file signatures."""

from pathlib import Path
import re
from urllib.parse import parse_qs, urlparse
import uuid

from fastapi import status

from app.core.exceptions import AppError

YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
    "youtu.be",
    "www.youtu.be",
}
SLUG_CLEAN_RE = re.compile(r"[^a-z0-9]+")
SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def slugify(value: str) -> str:
    slug = SLUG_CLEAN_RE.sub("-", value.lower().strip()).strip("-")
    if not slug:
        raise AppError(
            "Unable to generate a valid URL slug from the provided text.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_SLUG",
        )
    return slug[:200]


def sanitize_slug(value: str | None, fallback_title: str) -> str:
    source = value.strip() if value and value.strip() else fallback_title
    return slugify(source)


def generate_unique_slug(
    title: str,
    exists_fn,
    *,
    fallback_prefix: str = "item",
) -> str:
    """Build a URL-safe unique slug from a title without exposing slugs in the UI."""
    cleaned = SLUG_CLEAN_RE.sub("-", (title or "").lower().strip()).strip("-")
    base = (cleaned[:180].strip("-")) or f"{fallback_prefix}-{uuid.uuid4().hex[:8]}"
    candidate = base
    suffix = 2
    while exists_fn(candidate):
        tail = f"-{suffix}"
        candidate = f"{base[: 200 - len(tail)].rstrip('-')}{tail}"
        suffix += 1
    return candidate


def extract_youtube_video_id(raw_input: str) -> str:
    """Validate a YouTube URL or 11-char video ID and return ONLY the 11-char ID.

    Rejects arbitrary iframe HTML, non-YouTube domains, and malformed IDs (FR-LESSON-003/004).
    """
    if not raw_input or not raw_input.strip():
        raise AppError(
            "A valid YouTube URL or video ID is required.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        )

    value = raw_input.strip()
    if "<" in value or ">" in value or "iframe" in value.lower():
        raise AppError(
            "HTML iframe markup is not allowed. Paste a standard YouTube URL or video ID.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        )

    # Allow direct 11-character YouTube video ID
    if YOUTUBE_ID_RE.match(value):
        return value

    # Prepend scheme if user omitted https://
    candidate = value if "://" in value else f"https://{value}"
    try:
        parsed = urlparse(candidate)
    except ValueError as exc:
        raise AppError(
            "Invalid YouTube URL format.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        ) from exc

    if parsed.scheme not in ("http", "https"):
        raise AppError(
            "Only http/https YouTube URLs are allowed.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        )

    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_YOUTUBE_HOSTS:
        raise AppError(
            "Only official YouTube URLs (youtube.com or youtu.be) are supported.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        )

    video_id: str | None = None
    path_parts = [p for p in parsed.path.split("/") if p]

    if host in ("youtu.be", "www.youtu.be"):
        if path_parts:
            video_id = path_parts[0]
    elif path_parts and path_parts[0] == "watch":
        qs = parse_qs(parsed.query)
        vals = qs.get("v")
        if vals:
            video_id = vals[0]
    elif len(path_parts) >= 2 and path_parts[0] in ("embed", "shorts", "live"):
        video_id = path_parts[1]
    elif parsed.path == "/watch":
        qs = parse_qs(parsed.query)
        vals = qs.get("v")
        if vals:
            video_id = vals[0]

    if not video_id or not YOUTUBE_ID_RE.match(video_id):
        raise AppError(
            "Could not extract a valid 11-character YouTube video ID from the URL.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_YOUTUBE_URL",
        )

    return video_id


def sanitize_filename(filename: str | None, default: str = "document.pdf") -> str:
    if not filename:
        return default
    name = Path(filename).name.strip()
    name = SAFE_FILENAME_RE.sub("_", name).strip("._")
    if not name:
        return default
    return name[:200]


def generate_object_key(prefix: str, extension: str) -> str:
    clean_prefix = prefix.strip("/").replace("..", "")
    clean_ext = extension if extension.startswith(".") else f".{extension}"
    return f"{clean_prefix}/{uuid.uuid4().hex}{clean_ext.lower()}"


def validate_pdf_bytes(data: bytes, filename: str | None, content_type: str | None, max_bytes: int) -> tuple[str, str]:
    """Validate PDF extension, declared MIME type, magic bytes, and size."""
    if not data:
        raise AppError(
            "The uploaded file is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="EMPTY_FILE",
        )
    if len(data) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise AppError(
            f"PDF exceeds the maximum allowed size of {limit_mb} MB.",
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            code="PAYLOAD_TOO_LARGE",
        )

    safe_name = sanitize_filename(filename, "document.pdf")
    ext = Path(safe_name).suffix.lower()
    if ext != ".pdf":
        raise AppError(
            "Only PDF (.pdf) documents are permitted.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="UNSUPPORTED_FILE_TYPE",
        )

    declared = (content_type or "").lower().split(";")[0].strip()
    if declared and declared not in ("application/pdf", "application/octet-stream"):
        raise AppError(
            "Invalid MIME type for a PDF document.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="UNSUPPORTED_FILE_TYPE",
        )

    # Check PDF signature header
    if not data[:1024].lstrip().startswith(b"%PDF-"):
        raise AppError(
            "The uploaded file does not appear to be a valid PDF document.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_FILE_SIGNATURE",
        )

    return safe_name, "application/pdf"


def validate_image_bytes(data: bytes, filename: str | None, content_type: str | None, max_bytes: int) -> tuple[str, str, str]:
    """Validate JPEG/PNG/WebP image upload by magic bytes and size.

    Returns (safe_filename, detected_mime, canonical_extension).
    """
    if not data:
        raise AppError(
            "The uploaded image is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="EMPTY_FILE",
        )
    if len(data) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise AppError(
            f"Image exceeds the maximum allowed size of {limit_mb} MB.",
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            code="PAYLOAD_TOO_LARGE",
        )

    detected_mime: str | None = None
    if data.startswith(b"\xff\xd8\xff"):
        detected_mime = "image/jpeg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_mime = "image/png"
    elif len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        detected_mime = "image/webp"

    if not detected_mime:
        raise AppError(
            "Only valid JPEG, PNG, or WebP images are supported.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="UNSUPPORTED_FILE_TYPE",
        )

    safe_name = sanitize_filename(filename, f"image{ALLOWED_IMAGE_TYPES[detected_mime]}")
    ext = ALLOWED_IMAGE_TYPES[detected_mime]
    return safe_name, detected_mime, ext


def strip_control_chars(value: str) -> str:
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value).strip()
