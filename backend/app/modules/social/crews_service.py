"""Communities/Crews membership and cooperative, non-shaming weekly Crew Sprints."""

from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import RecoverySession, SleepLog
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.models import Meal
from app.modules.social.models import Community, CommunityMember
from app.modules.social.models_v2 import CrewSprint, CrewSprintScore
from app.modules.social.seed_cold_start import seed_communities


def _resolve_division(total_points: float) -> str:
    if total_points >= 100.0:
        return "Gold"
    if total_points >= 50.0:
        return "Silver"
    if total_points >= 20.0:
        return "Bronze"
    return "Open"


def _local_date(dt: datetime, tz: ZoneInfo) -> date:
    if dt.tzinfo is None:
        return dt.date()
    return dt.astimezone(tz).date()


def list_crews(db: Session, user: User) -> list[dict[str, Any]]:
    """List Communities/Crews with member counts, membership flag, invite codes, and active sprints."""
    seed_communities(db)
    crews = db.scalars(select(Community).order_by(Community.is_official.desc(), Community.name.asc())).all()
    joined_ids = set(
        db.scalars(select(CommunityMember.community_id).where(CommunityMember.user_id == user.id)).all()
    )
    out: list[dict[str, Any]] = []
    for c in crews:
        member_count = db.scalar(select(func.count(CommunityMember.id)).where(CommunityMember.community_id == c.id)) or 0
        sprint = db.scalar(
            select(CrewSprint)
            .where(CrewSprint.community_id == c.id, CrewSprint.is_active.is_(True))
            .order_by(desc(CrewSprint.created_at))
        )
        out.append({
            "id": c.id,
            "name": c.name,
            "category": c.category,
            "description": c.description,
            "invite_code": c.invite_code,
            "is_official": c.is_official,
            "member_count": int(member_count),
            "joined": c.id in joined_ids,
            "active_sprint": {
                "id": sprint.id,
                "title": sprint.title,
                "division": sprint.tier_label,
                "start_date": str(sprint.start_date),
                "end_date": str(sprint.end_date),
            } if sprint else None,
        })
    return out


def join_crew(
    db: Session, user: User, *, community_id: str | None = None, invite_code: str | None = None
) -> dict[str, Any]:
    """Join a Crew by ID or shareable invite_code."""
    seed_communities(db)
    comm: Community | None = None
    if community_id:
        comm = db.get(Community, community_id)
    elif invite_code:
        comm = db.scalar(select(Community).where(Community.invite_code == invite_code.strip().upper()))
    if comm is None:
        raise VitalAppError(status_code=404, error_code="crew_not_found", title="Crew Not Found", detail="Community/Crew not found")

    existing = db.scalar(
        select(CommunityMember).where(CommunityMember.community_id == comm.id, CommunityMember.user_id == user.id)
    )
    if not existing:
        db.add(CommunityMember(community_id=comm.id, user_id=user.id))
        db.commit()
    return {"community_id": comm.id, "name": comm.name, "joined": True}


def leave_crew(db: Session, user: User, community_id: str) -> dict[str, Any]:
    """Leave a Community/Crew without penalty."""
    row = db.scalar(
        select(CommunityMember).where(CommunityMember.community_id == community_id, CommunityMember.user_id == user.id)
    )
    if row:
        db.delete(row)
        db.commit()
    return {"community_id": community_id, "joined": False}


def get_or_start_crew_sprint(db: Session, user: User, community_id: str) -> CrewSprint:
    """Return active weekly ISO CrewSprint for a community or start a kindness-first Open sprint."""
    if not is_enabled(db, "social_v2_crews", default=True):
        raise VitalAppError(status_code=503, error_code="crews_disabled", title="Crews Disabled", detail="Crew sprints are disabled.")
    comm = db.get(Community, community_id)
    if comm is None:
        raise VitalAppError(status_code=404, error_code="crew_not_found", title="Crew Not Found", detail="Community/Crew not found")

    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(prof.timezone if prof else "Asia/Kolkata")
    existing = db.scalar(
        select(CrewSprint).where(
            CrewSprint.community_id == community_id,
            CrewSprint.is_active.is_(True),
            CrewSprint.start_date <= local_today,
            CrewSprint.end_date >= local_today,
        )
    )
    if existing is not None:
        return existing

    iso_year, iso_week, iso_weekday = local_today.isocalendar()
    week_start = local_today - timedelta(days=iso_weekday - 1)
    week_end = week_start + timedelta(days=6)
    sprint = CrewSprint(
        community_id=community_id,
        title=f"{comm.name} Week {iso_week} ({iso_year}) Sprint",
        goal_type="healthy_days",
        target_score=20,
        start_date=week_start,
        end_date=week_end,
        tier_label="Open",
        is_active=True,
    )
    db.add(sprint)
    db.commit()
    db.refresh(sprint)
    return sprint


def sync_crew_sprint_score(db: Session, user: User, sprint_id: str) -> CrewSprintScore:
    """Compute and upsert positive improvement points and healthy days for a CrewSprint."""
    sprint = db.get(CrewSprint, sprint_id)
    if sprint is None:
        raise VitalAppError(status_code=404, error_code="sprint_not_found", title="Sprint Not Found", detail="Crew sprint not found")
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    tz_name = prof.timezone if prof else "Asia/Kolkata"
    tz = ZoneInfo(validate_iana_timezone(tz_name))

    active_days: set[date] = set()
    workouts_done = 0
    for ws in db.scalars(select(WorkoutSession).where(WorkoutSession.user_id == user.id, WorkoutSession.status == "completed", WorkoutSession.scheduled_date >= sprint.start_date, WorkoutSession.scheduled_date <= sprint.end_date)).all():
        workouts_done += 1
        active_days.add(ws.scheduled_date)

    steps_total = 0
    hydration_days: set[date] = set()
    for act in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user.id)).all():
        d = _local_date(act.recorded_at, tz)
        if sprint.start_date <= d <= sprint.end_date:
            active_days.add(d)
            steps_total += max(0, int(act.steps))
            if act.hydration_ml > 0:
                hydration_days.add(d)

    for rec in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user.id)).all():
        d = _local_date(rec.completed_at, tz)
        if sprint.start_date <= d <= sprint.end_date:
            active_days.add(d)
    for sl in db.scalars(select(SleepLog).where(SleepLog.user_id == user.id, SleepLog.log_date >= sprint.start_date, SleepLog.log_date <= sprint.end_date)).all():
        active_days.add(sl.log_date)
    for meal in db.scalars(select(Meal).where(Meal.user_id == user.id)).all():
        d = _local_date(meal.logged_at, tz)
        if sprint.start_date <= d <= sprint.end_date:
            active_days.add(d)

    healthy_days = len(active_days)
    points = float(max(0, healthy_days * 5 + workouts_done * 3 + min(steps_total // 2000, 15) + min(len(hydration_days) * 2, 10)))

    row = db.scalar(select(CrewSprintScore).where(CrewSprintScore.sprint_id == sprint_id, CrewSprintScore.user_id == user.id))
    if row is None:
        row = CrewSprintScore(sprint_id=sprint_id, user_id=user.id, points=points, healthy_days=healthy_days)
        db.add(row)
    else:
        row.points = points
        row.healthy_days = healthy_days
    db.commit()
    db.refresh(row)
    return row


def get_crew_sprint_leaderboard(db: Session, user: User, community_id: str) -> dict[str, Any]:
    """Return active CrewSprint progress, kindness-first division, and cooperative member contributions."""
    sprint = get_or_start_crew_sprint(db, user, community_id)
    is_member = bool(db.scalar(select(CommunityMember.id).where(CommunityMember.community_id == community_id, CommunityMember.user_id == user.id)))
    if is_member:
        sync_crew_sprint_score(db, user, sprint.id)

    rows = db.scalars(
        select(CrewSprintScore).where(CrewSprintScore.sprint_id == sprint.id).order_by(desc(CrewSprintScore.points), desc(CrewSprintScore.healthy_days))
    ).all()
    team_points = round(sum(max(0.0, r.points) for r in rows), 1)
    team_healthy_days = sum(max(0, r.healthy_days) for r in rows)
    division = _resolve_division(team_points)
    if sprint.tier_label != division:
        sprint.tier_label = division
        db.commit()

    entries: list[dict[str, Any]] = []
    for idx, r in enumerate(rows, start=1):
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == r.user_id))
        entries.append({
            "rank": idx,
            "user_id": r.user_id,
            "display_name": prof.display_name if prof else "VITAL Member",
            "username": prof.username if prof else None,
            "points": r.points,
            "healthy_days": r.healthy_days,
        })

    return {
        "sprint_id": sprint.id,
        "community_id": community_id,
        "title": sprint.title,
        "goal_type": sprint.goal_type,
        "target_score": sprint.target_score,
        "start_date": str(sprint.start_date),
        "end_date": str(sprint.end_date),
        "division": division,
        "divisions": ["Open", "Bronze", "Silver", "Gold"],
        "team_points": team_points,
        "team_healthy_days": team_healthy_days,
        "entries": entries,
    }
