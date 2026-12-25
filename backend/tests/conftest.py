"""Pytest fixtures for isolated API testing against in-memory/temp SQLite + fake R2 storage."""

import os
from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Set safe test env BEFORE importing app
os.environ["APP_ENV"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-at-least-32-chars-long"
os.environ["COOKIE_SECURE"] = "false"
os.environ["RATE_LIMIT_ENABLED"] = "false"

from app.core.config import get_settings

get_settings.cache_clear()

from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.entities import Admin
from app.services.email import set_email_service
from app.services.storage import set_storage_service

limiter.enabled = False


class FakeR2Storage:
    """In-memory fake Cloudflare R2 backend for unit/integration tests."""

    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}
        self.deleted_keys: list[str] = []

    def upload_bytes(self, object_key: str, data: bytes, content_type: str) -> None:
        self.objects[object_key] = (data, content_type)

    def delete_object(self, object_key: str) -> None:
        self.deleted_keys.append(object_key)
        self.objects.pop(object_key, None)

    def get_access_url(
        self,
        object_key: str,
        *,
        filename: str | None = None,
        inline: bool = True,
        expires_in: int | None = None,
    ) -> str:
        mode = "inline" if inline else "attachment"
        return f"https://fake-r2.local/{object_key}?mode={mode}&name={filename or ''}"

    def get_public_image_url(self, object_key: str | None) -> str | None:
        if not object_key:
            return None
        return f"https://fake-r2.local/{object_key}"


class FakeEmailService:
    """In-memory fake email backend for unit/integration tests."""

    def __init__(self) -> None:
        self.sent: list[dict] = []
        self.should_fail: bool = False

    def send_contact_notification(
        self,
        *,
        to_email: str,
        message_id,
        sender_name: str,
        sender_email: str,
        subject: str,
        message: str,
        submitted_at=None,
    ) -> bool:
        if self.should_fail:
            raise RuntimeError("SMTP connection failed")
        self.sent.append(
            {
                "to_email": to_email,
                "message_id": message_id,
                "sender_name": sender_name,
                "sender_email": sender_email,
                "subject": subject,
                "message": message,
                "submitted_at": submitted_at,
            }
        )
        return True


@pytest.fixture()
def fake_storage():
    storage = FakeR2Storage()
    set_storage_service(storage)
    return storage


@pytest.fixture()
def fake_email():
    service = FakeEmailService()
    set_email_service(service)
    yield service
    set_email_service(None)


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def admin_creds():
    return {
        "username": "owner",
        "email": "owner@example.com",
        "password": "StrongTestPassword!123",
    }


@pytest.fixture()
def seeded_admin(db_session, admin_creds):
    admin = Admin(
        username=admin_creds["username"],
        email=admin_creds["email"],
        password_hash=hash_password(admin_creds["password"]),
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)
    return admin


@pytest.fixture()
def client(db_session, fake_storage, fake_email, seeded_admin):
    app = create_app()

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def auth_client(client, admin_creds):
    res = client.post(
        "/api/v1/auth/login",
        json={
            "username_or_email": admin_creds["username"],
            "password": admin_creds["password"],
        },
    )
    assert res.status_code == 200, res.text
    csrf_token = client.cookies.get("csrf_token")
    assert csrf_token
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client
