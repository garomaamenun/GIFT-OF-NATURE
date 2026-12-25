from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Educational Portfolio"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # Database (NeonDB PostgreSQL in production/dev)
    database_url: str = "sqlite:///./dev.db"

    # Security / JWT / Cookies
    secret_key: str = "dev-only-change-me-to-a-long-random-secret-key-please"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    access_cookie_name: str = "access_token"
    refresh_cookie_name: str = "refresh_token"
    csrf_cookie_name: str = "csrf_token"

    # Cloudflare R2 (server-side only)
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = ""
    r2_endpoint_url: str = ""
    r2_public_base_url: str = ""
    r2_signed_url_expire_seconds: int = 900

    # CORS / Frontend
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173"

    # Upload policy
    max_pdf_size_mb: int = 20
    max_image_size_mb: int = 5

    # Email / SMTP notifications (server-side only)
    email_enabled: bool = True
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    smtp_from_email: str = ""
    smtp_from_name: str = ""
    smtp_timeout_seconds: int = 10
    contact_notify_email: str = ""

    # Rate limits
    rate_limit_enabled: bool = True
    rate_limit_login: str = "5/minute"
    rate_limit_contact: str = "5/minute"
    rate_limit_upload: str = "20/minute"

    # Pagination
    default_page_size: int = 12
    max_page_size: int = 100

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if not isinstance(value, str):
            return value
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @field_validator("cookie_domain", mode="before")
    @classmethod
    def empty_str_to_none(cls, value: str | None) -> str | None:
        if value == "":
            return None
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        # Never allow wildcard with credentials
        return [o for o in origins if o != "*"]

    @property
    def max_pdf_size_bytes(self) -> int:
        return self.max_pdf_size_mb * 1024 * 1024

    @property
    def max_image_size_bytes(self) -> int:
        return self.max_image_size_mb * 1024 * 1024

    @property
    def r2_configured(self) -> bool:
        return bool(
            self.r2_access_key_id
            and self.r2_secret_access_key
            and self.r2_bucket_name
            and self.effective_r2_endpoint_url
        )

    @property
    def effective_r2_endpoint_url(self) -> str:
        if self.r2_endpoint_url:
            return self.r2_endpoint_url.rstrip("/")
        if self.r2_account_id:
            return f"https://{self.r2_account_id}.r2.cloudflarestorage.com"
        return ""

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @property
    def effective_smtp_from_email(self) -> str:
        return (self.smtp_from_email or self.smtp_username).strip()

    @property
    def effective_smtp_from_name(self) -> str:
        return (self.smtp_from_name or self.app_name).strip()

    @property
    def smtp_configured(self) -> bool:
        return bool(self.email_enabled and self.smtp_host.strip() and self.effective_smtp_from_email)


@lru_cache
def get_settings() -> Settings:
    return Settings()
