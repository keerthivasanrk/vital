"""Authentication and RBAC FastAPI dependencies."""

from datetime import datetime
from typing import Protocol

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import Base, get_db
from app.core.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


class AuthenticatedUser(Protocol):
    """Structural representation of an authenticated user without importing domain modules."""

    id: str
    role: str
    is_active: bool
    deleted_at: datetime | None


def _load_user(db: Session, user_id: str) -> AuthenticatedUser | None:
    for mapper in Base.registry.mappers:
        if mapper.local_table.name == "users":
            user_model = mapper.class_
            user: AuthenticatedUser | None = db.get(user_model, user_id)
            return user
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="User model is not registered",
    )


def authenticate_access_token(db: Session, token: str) -> AuthenticatedUser | None:
    """Validate a JWT access token and load the corresponding active user, or return None."""
    try:
        payload = decode_access_token(token)
    except jwt.PyJWTError:
        return None
    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        return None
    user = _load_user(db, user_id)
    if not user or not user.is_active or user.deleted_at is not None:
        return None
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authentication token"
        )
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        ) from exc

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject"
        )

    user = _load_user(db, user_id)
    if not user or not user.is_active or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User account unavailable"
        )
    return user


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthenticatedUser | None:
    """Return authenticated active user when valid Bearer token is supplied, else None."""
    if credentials is None:
        return None
    return authenticate_access_token(db, credentials.credentials)


def require_admin(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Admin privileges required"
        )
    return user


def require_moderator(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    if user.role not in {"admin", "moderator"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Moderator privileges required"
        )
    return user


def require_coach_role(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Require an active verified coach or admin role without importing domain models."""
    if user.role not in {"coach", "verified_coach", "admin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Coach privileges required"
        )
    return user
