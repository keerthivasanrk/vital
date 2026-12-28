"""Simulation clock, local-day patching, and evidence factory for XP economy simulation."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session


class SimClock:
    """Mutable deterministic simulation clock for multi-day XP economy testing."""

    def __init__(self, start_utc: datetime) -> None:
        self.now_utc = start_utc

    def set_day(self, base_utc: datetime, day_index: int) -> date:
        """Advance simulation clock to day_index and return IST calendar date."""
        self.now_utc = base_utc + timedelta(days=day_index)
        return self.now_utc.astimezone(ZoneInfo("Asia/Kolkata")).date()


@contextmanager
def patched_day_bounds(clock: SimClock) -> Iterator[None]:
    """Temporarily point gamification local-day bounds at the simulated clock."""
    from app.modules.gamification import (
        catalog,
        daily_drop_service,
        rhythm_metrics,
        rhythm_service,
        xp_ledger,
    )

    def _sim_bounds(tz_name: str | None = "Asia/Kolkata") -> tuple[date, datetime, datetime]:
        tz = ZoneInfo(tz_name or "Asia/Kolkata")
        local_d = clock.now_utc.astimezone(tz).date()
        start_utc = datetime.combine(local_d, time.min, tzinfo=tz).astimezone(UTC)
        end_utc = datetime.combine(local_d, time.max, tzinfo=tz).astimezone(UTC)
        return local_d, start_utc, end_utc

    targets = (xp_ledger, daily_drop_service, catalog, rhythm_service, rhythm_metrics)
    originals = [getattr(mod, "user_local_day_bounds", None) for mod in targets]
    for mod in targets:
        if hasattr(mod, "user_local_day_bounds"):
            mod.user_local_day_bounds = _sim_bounds
    try:
        yield
    finally:
        for mod, orig in zip(targets, originals, strict=True):
            if orig is not None:
                mod.user_local_day_bounds = orig


def make_sim_evidence(
    db: Session,
    *,
    user_id: str,
    activity_type: str,
    day_idx: int,
    seq: int,
    clock: SimClock,
) -> tuple[str, bool]:
    """Create a simulated CaptureSession + ActivityEvidence gated by check_submission_velocity."""
    from app.modules.verification.anti_cheat import check_submission_velocity
    from app.modules.verification.models import ActivityEvidence, CaptureSession

    burst_finding = check_submission_velocity(
        db, user_id, window_minutes=15, max_count=6, now_utc=clock.now_utc
    )
    is_flagged = burst_finding is not None
    cap = CaptureSession(
        user_id=user_id,
        activity_type=activity_type,
        nonce=f"sim-{user_id[:6]}-{day_idx}-{seq}",
        device_integrity_ok=not is_flagged,
        expires_at=clock.now_utc + timedelta(minutes=10),
        used_at=clock.now_utc,
    )
    db.add(cap)
    db.flush()
    ev = ActivityEvidence(
        user_id=user_id,
        session_id=cap.id,
        activity_type=activity_type,
        storage_bucket="vital-evidence-private",
        storage_key=f"sim/{user_id}/{day_idx}/{seq}.jpg",
        sha256_hash=f"{day_idx:02x}{seq:02x}" * 16,
        phash_hex=f"{day_idx:04x}{seq:04x}01234567",
        status="review_required" if is_flagged else "evidence_accepted",
        ai_confidence=0.3 if is_flagged else 0.92,
        is_demo=False,
        created_at=clock.now_utc,
    )
    db.add(ev)
    db.flush()
    return ev.id, is_flagged
