"""Seasons and non-shaming opt-in Weekly Leagues (Open, Pace, Stride, Peak)."""

import calendar
from datetime import date, datetime, timedelta
from typing import Any, Final
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, user_local_day_bounds, utcnow, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import RecoverySession, SleepLog
from app.modules.gamification.models import LeaderboardSnapshot, XpLedger
from app.modules.gamification.models_v2 import LeagueStanding, Season
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.nutrition.models import Meal

_DIVISION_RANK: Final[dict[str, int]] = {"Open": 0, "Pace": 1, "Stride": 2, "Peak": 3}
_DIVISIONS: Final[tuple[str, ...]] = ("Open", "Pace", "Stride", "Peak")


def _local_date(dt: datetime, tz: ZoneInfo) -> date:
    return (ensure_utc(dt) or utcnow()).astimezone(tz).date()


def _resolve_division(weekly_xp: int, healthy_days: int) -> str:
    if weekly_xp >= 400 and healthy_days >= 5:
        return "Peak"
    if weekly_xp >= 220 and healthy_days >= 3:
        return "Stride"
    if weekly_xp >= 100 and healthy_days >= 2:
        return "Pace"
    return "Open"


def ensure_active_season(db: Session, local_today: date | None = None) -> Season:
    """Return the active seasonal cycle covering `local_today`, creating one idempotently."""
    ref_day = local_today or utcnow().date()
    season = db.scalar(
        select(Season).where(
            Season.is_active.is_(True), Season.start_date <= ref_day, Season.end_date >= ref_day
        )
    )
    if season is not None:
        return season

    code = f"season_{ref_day.strftime('%Y_%m')}"
    existing_by_code = db.scalar(select(Season).where(Season.code == code))
    if existing_by_code is not None:
        existing_by_code.is_active = True
        db.commit()
        return existing_by_code

    last_dom = calendar.monthrange(ref_day.year, ref_day.month)[1]
    season = Season(
        code=code,
        title=f"Aura Season — {ref_day.strftime('%B %Y')}",
        theme_key="aura_core",
        start_date=date(ref_day.year, ref_day.month, 1),
        end_date=date(ref_day.year, ref_day.month, last_dom),
        is_active=True,
        cosmetic_reward_code="flex_aura_prism",
    )
    db.add(season)
    db.commit()
    db.refresh(season)
    return season


def _compute_week_stats(
    db: Session, user_id: str, week_start: date, week_end: date, tz: ZoneInfo
) -> tuple[int, int]:
    active_days: set[date] = set()
    weekly_xp = 0
    for xp in db.scalars(select(XpLedger).where(XpLedger.user_id == user_id)).all():
        d = _local_date(xp.created_at, tz)
        if week_start <= d <= week_end:
            weekly_xp += max(0, int(xp.xp_amount))
            active_days.add(d)
    for ws in db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.status == "completed",
            WorkoutSession.scheduled_date >= week_start,
            WorkoutSession.scheduled_date <= week_end,
        )
    ).all():
        active_days.add(ws.scheduled_date)
    for act in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all():
        d = _local_date(act.recorded_at, tz)
        if week_start <= d <= week_end and (act.steps > 0 or act.hydration_ml > 0 or act.duration_minutes > 0):
            active_days.add(d)
    for meal in db.scalars(select(Meal).where(Meal.user_id == user_id)).all():
        d = _local_date(meal.logged_at, tz)
        if week_start <= d <= week_end:
            active_days.add(d)
    for rec in db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all():
        d = _local_date(rec.completed_at, tz)
        if week_start <= d <= week_end:
            active_days.add(d)
    for sl in db.scalars(
        select(SleepLog).where(
            SleepLog.user_id == user_id, SleepLog.log_date >= week_start, SleepLog.log_date <= week_end
        )
    ).all():
        active_days.add(sl.log_date)
    return weekly_xp, len(active_days)


def get_league_overview(db: Session, user: User) -> dict[str, Any]:
    """Compute opt-in weekly league standings, division tiers, and snapshots without shame."""
    if not is_enabled(db, "gamification_seasons_leagues", default=True):
        raise VitalAppError(
            status_code=503,
            error_code="leagues_disabled",
            title="Leagues Disabled",
            detail="Seasonal Weekly Leagues are currently disabled.",
        )

    viewer_prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    viewer_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    opted_in = bool(viewer_settings and viewer_settings.show_on_leaderboards)
    local_today, _, _ = user_local_day_bounds(viewer_prof.timezone if viewer_prof else "Asia/Kolkata")
    season = ensure_active_season(db, local_today)

    iso_year, iso_week, iso_weekday = local_today.isocalendar()
    week_key = f"{iso_year}-W{iso_week:02d}"
    week_start = local_today - timedelta(days=iso_weekday - 1)
    week_end = week_start + timedelta(days=6)

    opted_rows = db.execute(
        select(UserProfile)
        .join(User, User.id == UserProfile.user_id)
        .join(UserSettings, UserSettings.user_id == UserProfile.user_id)
        .where(User.is_active.is_(True), UserSettings.show_on_leaderboards.is_(True))
    ).scalars().all()

    scored: list[tuple[int, int, str, str, UserProfile]] = []
    for prof in opted_rows:
        tz = ZoneInfo(validate_iana_timezone(prof.timezone or "Asia/Kolkata"))
        w_xp, h_days = _compute_week_stats(db, prof.user_id, week_start, week_end, tz)
        div = _resolve_division(w_xp, h_days)
        scored.append((w_xp, h_days, div, prof.display_name.lower(), prof))

    scored.sort(key=lambda item: (-item[0], -item[1], item[3], item[4].user_id))
    existing_standings = {
        ls.user_id: ls
        for ls in db.scalars(
            select(LeagueStanding).where(
                LeagueStanding.season_id == season.id, LeagueStanding.week_key == week_key
            )
        ).all()
    }

    entries: list[dict[str, Any]] = []
    my_standing: dict[str, Any] | None = None
    for idx, (w_xp, h_days, div, _, prof) in enumerate(scored, start=1):
        row = existing_standings.get(prof.user_id)
        prev_div = row.division if row is not None else "Open"
        promoted = (_DIVISION_RANK[div] > _DIVISION_RANK.get(prev_div, 0)) or bool(row and row.promoted)
        if row is None:
            row = LeagueStanding(
                season_id=season.id,
                user_id=prof.user_id,
                week_key=week_key,
                division=div,
                weekly_xp=w_xp,
                healthy_days=h_days,
                rank_position=idx,
                promoted=promoted,
            )
            db.add(row)
        else:
            row.division, row.weekly_xp, row.healthy_days, row.rank_position, row.promoted = (
                div, w_xp, h_days, idx, promoted
            )
        entry = {
            "rank": idx,
            "user_id": prof.user_id,
            "display_name": prof.display_name,
            "username": prof.username,
            "division": div,
            "weekly_xp": w_xp,
            "healthy_days": h_days,
            "promoted": promoted,
        }
        entries.append(entry)
        if prof.user_id == user.id:
            my_standing = entry

    snap = db.scalar(
        select(LeaderboardSnapshot).where(
            LeaderboardSnapshot.category == "weekly_league",
            LeaderboardSnapshot.period_key == week_key,
        )
    )
    if snap is None:
        db.add(LeaderboardSnapshot(category="weekly_league", period_key=week_key, rankings=entries))
    else:
        snap.rankings = entries
    db.commit()

    my_div = str(my_standing["division"]) if my_standing else "Open"
    if not opted_in:
        encouragement = "Leagues are private by default. Opt in under Settings whenever you want seasonal milestones."
    elif my_standing and my_standing["promoted"]:
        encouragement = f"Steady consistency carried you into the {my_div} division — celebrate your own rhythm!"
    else:
        encouragement = f"{my_div} division moves at your own pace with zero relegation pressure."

    return {
        "season": {
            "id": season.id,
            "code": season.code,
            "title": season.title,
            "theme_key": season.theme_key,
            "start_date": str(season.start_date),
            "end_date": str(season.end_date),
            "cosmetic_reward_code": season.cosmetic_reward_code,
        },
        "week_key": week_key,
        "opted_in": opted_in,
        "division": my_div,
        "divisions": list(_DIVISIONS),
        "encouragement": encouragement,
        "my_standing": my_standing if opted_in else None,
        "entries": entries,
    }
