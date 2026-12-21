"""Database engine, session lifecycle, and portable column types."""

import uuid
from collections.abc import Generator
from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import JSON, DateTime, MetaData, create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

JSONVariant = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(UTC)


def ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive or offset datetimes to timezone-aware UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def format_utc_iso(dt: datetime | None) -> str | None:
    """Format a datetime as an ISO-8601 UTC string ending with 'Z'."""
    normalized = ensure_utc(dt)
    if normalized is None:
        return None
    return normalized.isoformat().replace("+00:00", "Z")


class InvalidTimezoneError(ValueError):
    """Raised when an unknown or empty IANA timezone identifier is provided."""

    def __init__(self, timezone_name: str) -> None:
        self.timezone_name = timezone_name
        super().__init__(f"Unknown IANA timezone: {timezone_name!r}")


def validate_iana_timezone(tz_name: str) -> str:
    """Validate and return a canonical IANA timezone name, raising ValueError if unknown."""
    cleaned = tz_name.strip()
    if not cleaned:
        raise InvalidTimezoneError(cleaned)
    try:
        ZoneInfo(cleaned)
    except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
        raise InvalidTimezoneError(cleaned) from exc
    return cleaned


def user_local_day_bounds(tz_name: str | None = "Asia/Kolkata") -> tuple[date, datetime, datetime]:
    """Return (local_date, start_of_local_day_utc, end_of_local_day_utc) for user's timezone."""
    try:
        tz = ZoneInfo(tz_name or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        tz = ZoneInfo("UTC")
    now_local = datetime.now(tz)
    local_d = now_local.date()
    start_utc = datetime.combine(local_d, time.min, tzinfo=tz).astimezone(UTC)
    end_utc = datetime.combine(local_d, time.max, tzinfo=tz).astimezone(UTC)
    return local_d, start_utc, end_utc


def new_uuid() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def build_engine(database_url: str | None = None):
    url = database_url or get_settings().database_url
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, connect_args=connect_args, future=True)


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def utc_column():
    return DateTime(timezone=True)

