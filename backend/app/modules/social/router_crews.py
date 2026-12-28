"""Communities, Crews, Crew Sprints, Invites, and Cold-Start Seeding sub-router."""

from typing import Any

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.social import service
from app.modules.social.models import Community
from app.modules.social.schemas import CrewJoinRequest, SocialInviteCreateRequest

social_crews_router = APIRouter(tags=["social"])


@social_crews_router.get("/communities")
def list_communities(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    service.seed_communities(db)
    rows = db.scalars(select(Community)).all()
    return [
        {"id": c.id, "name": c.name, "category": c.category, "description": c.description}
        for c in rows
    ]


@social_crews_router.post("/communities/{community_id}/join")
def join_community(
    community_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = service.join_crew(db, user, community_id=community_id)
    return {"community_id": res["community_id"], "joined": True}


@social_crews_router.get("/crews")
def get_crews(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_crews(db, user)}


@social_crews_router.post("/crews/join")
def join_crew_route(
    payload: CrewJoinRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.join_crew(
        db, user, community_id=payload.community_id, invite_code=payload.invite_code
    )


@social_crews_router.post("/crews/{community_id}/join")
def join_crew_by_id_route(
    community_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.join_crew(db, user, community_id=community_id)


@social_crews_router.post("/crews/{community_id}/leave")
def leave_crew_route(
    community_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.leave_crew(db, user, community_id)


@social_crews_router.get("/crews/{community_id}/sprint")
def crew_sprint_route(
    community_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_crew_sprint_leaderboard(db, user, community_id)


@social_crews_router.post("/invites", status_code=status.HTTP_201_CREATED)
def create_invite(
    payload: SocialInviteCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.create_social_invite(
        db,
        user,
        invite_type=payload.invite_type,
        target_id=payload.target_id,
        max_uses=payload.max_uses,
        expires_in_days=payload.expires_in_days,
    )


@social_crews_router.post("/invites/{code}/accept")
def accept_invite(
    code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.accept_social_invite(db, user, code)


@social_crews_router.post("/cold-start/seed")
def seed_cold_start(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.ensure_cold_start_seeded(db)
