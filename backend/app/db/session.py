from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(database_url: str | None = None):
    settings = get_settings()
    url = database_url or settings.database_url
    connect_args = {}
    kwargs = {"future": True}

    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        kwargs["pool_pre_ping"] = True
    else:
        # NeonDB pooler over WAN adds 300-750ms per SELECT 1 pre-ping.
        # Recycling connections every 180s avoids stale sockets without
        # penalizing every single API request with an extra round-trip.
        connect_args["connect_timeout"] = 10
        kwargs["pool_pre_ping"] = False
        kwargs["pool_size"] = 5
        kwargs["max_overflow"] = 10
        kwargs["pool_recycle"] = 180
        kwargs["pool_timeout"] = 20

    return create_engine(url, connect_args=connect_args, **kwargs)


engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
