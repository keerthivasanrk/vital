"""Pure deterministic smart hydration reminder scheduler respecting quiet hours, caps, and cooldowns."""

from datetime import datetime, time, timedelta
from typing import Any, Final

HYDRATION_COOLDOWN_MINUTES: Final[int] = 90


def _parse_hhmm(raw: str, fallback: time) -> time:
    try:
        hour_str, minute_str = raw.strip().split(":", 1)
        hour = int(hour_str)
        minute = int(minute_str)
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            return time(hour, minute)
    except (ValueError, TypeError, AttributeError):
        pass
    return fallback


def _is_in_quiet_hours(candidate: time, q_start: time, q_end: time) -> bool:
    if q_start == q_end:
        return False
    if q_start > q_end:
        return candidate >= q_start or candidate < q_end
    return q_start <= candidate < q_end


def _advance_out_of_quiet_hours(
    candidate_dt: datetime, q_start: time, q_end: time
) -> datetime | None:
    """Move candidate past quiet hours on the same local date, or return None if rest of day is quiet."""
    t = candidate_dt.time()
    if not _is_in_quiet_hours(t, q_start, q_end):
        return candidate_dt
    if q_start > q_end:
        if t >= q_start:
            return None
        return datetime.combine(candidate_dt.date(), q_end, tzinfo=candidate_dt.tzinfo)
    return datetime.combine(candidate_dt.date(), q_end, tzinfo=candidate_dt.tzinfo)


def compute_smart_hydration_schedule(
    *,
    now_local: datetime,
    logged_ml: int,
    target_ml: int,
    last_log_local: datetime | None,
    workout_completed_recently: bool,
    hot_climate: bool,
    quiet_hours_start: str,
    quiet_hours_end: str,
    daily_cap: int,
    enabled: bool,
) -> dict[str, Any]:
    """Compute remaining local-day hydration reminder times with cooldown and quiet-hour suppression."""
    q_start = _parse_hhmm(quiet_hours_start, time(22, 30))
    q_end = _parse_hhmm(quiet_hours_end, time(7, 0))
    cap = max(0, int(daily_cap))

    suppressed_reasons: list[str] = []
    if not enabled:
        suppressed_reasons.append("smart_reminders_disabled")
    if logged_ml >= target_ml:
        suppressed_reasons.append("goal_reached")
    if cap <= 0:
        suppressed_reasons.append("daily_cap_reached")
    if _is_in_quiet_hours(now_local.time(), q_start, q_end):
        suppressed_reasons.append("quiet_hours_active")

    if last_log_local is not None:
        since_log_seconds = (now_local - last_log_local).total_seconds()
        if 0 <= since_log_seconds < HYDRATION_COOLDOWN_MINUTES * 60:
            suppressed_reasons.append("recent_log_cooldown")

    boost_note = (
        "Workout completed recently: consider sipping 250-500 mL steadily over the next hour to rehydrate."
        if workout_completed_recently
        else None
    )

    scheduled_times: list[str] = []
    if enabled and logged_ml < target_ml and cap > 0:
        cooldown_end = (
            last_log_local + timedelta(minutes=HYDRATION_COOLDOWN_MINUTES)
            if last_log_local is not None
            else now_local
        )
        initial_offset = timedelta(minutes=15 if workout_completed_recently else 30)
        candidate = max(now_local + initial_offset, cooldown_end)
        if candidate.second or candidate.microsecond:
            candidate = candidate.replace(second=0, microsecond=0) + timedelta(minutes=1)

        step = timedelta(minutes=90 if (hot_climate or workout_completed_recently) else 120)
        end_of_day = datetime.combine(now_local.date(), time(23, 59), tzinfo=now_local.tzinfo)

        while candidate <= end_of_day and len(scheduled_times) < cap:
            adjusted = _advance_out_of_quiet_hours(candidate, q_start, q_end)
            if adjusted is None or adjusted > end_of_day:
                break
            scheduled_times.append(adjusted.strftime("%H:%M"))
            candidate = adjusted + step

    return {
        "enabled": enabled,
        "scheduled_times": scheduled_times,
        "next_reminder_time": scheduled_times[0] if scheduled_times else None,
        "suppressed": bool(suppressed_reasons),
        "suppressed_reasons": suppressed_reasons,
        "post_workout_boost": workout_completed_recently,
        "post_workout_boost_note": boost_note,
        "daily_cap": cap,
        "quiet_hours": {
            "start": q_start.strftime("%H:%M"),
            "end": q_end.strftime("%H:%M"),
        },
        "cooldown_minutes": HYDRATION_COOLDOWN_MINUTES,
        "remaining_ml": max(0, target_ml - logged_ml),
    }
