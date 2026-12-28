# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   python scripts/ci/simulate_xp_economy.py
# Or from backend/:
#   python ../scripts/ci/simulate_xp_economy.py
"""30-day deterministic healthy vs adversarial bot grind simulation against real XP & anti-cheat."""

from __future__ import annotations

import json
import sys
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, time
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

from simulate_xp_helpers import SimClock, make_sim_evidence, patched_day_bounds  # noqa: E402


@dataclass(frozen=True, slots=True)
class XpSimulationReport:
    """Summary metrics and invariant assertions from the 30-day XP simulation."""

    days_simulated: int
    theoretical_daily_ceiling: int
    healthy_total_xp: int
    healthy_max_daily_xp: int
    healthy_final_streak: int
    bot_total_xp: int
    bot_max_daily_xp: int
    velocity_bursts_blocked: int
    replay_attempts_blocked: int
    duplicate_daily_drops_blocked: int
    exploits_detected: int
    passed: bool
    failures: list[str]


def _day_xp_total(db: Session, user_id: str, local_d, clock: SimClock) -> int:
    from app.modules.gamification.models import XpLedger

    _ = clock
    tz = ZoneInfo("Asia/Kolkata")
    day_start = datetime.combine(local_d, time.min, tzinfo=tz).astimezone(UTC)
    day_end = datetime.combine(local_d, time.max, tzinfo=tz).astimezone(UTC)
    return int(
        db.scalar(
            select(func.coalesce(func.sum(XpLedger.xp_amount), 0)).where(
                XpLedger.user_id == user_id,
                XpLedger.created_at >= day_start,
                XpLedger.created_at <= day_end,
            )
        )
        or 0
    )


def run_xp_economy_simulation(days: int = 30) -> XpSimulationReport:
    """Run 30-day deterministic healthy vs bot simulation in an isolated in-memory SQLite DB."""
    repo_root = Path(__file__).resolve().parents[2]
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    import app.models  # noqa: F401
    from app.core.database import Base
    from app.core.errors import VitalAppError
    from app.modules.fitness.models import ActivitySession, WorkoutSession
    from app.modules.gamification.catalog import seed_gamification_catalog
    from app.modules.gamification.daily_drop_service import claim_daily_drop
    from app.modules.gamification.models import Streak, UserXpBalance, XpLedger
    from app.modules.gamification.xp_ledger import award_t0_self_report_xp, award_xp_server_side
    from app.modules.gamification.xp_rules import DAILY_XP_CAPS_BY_CODE, VerificationTier
    from app.modules.identity.models import User, UserConsent, UserProfile

    base_utc = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
    clock = SimClock(base_utc)
    ceiling = sum(DAILY_XP_CAPS_BY_CODE.values())
    eng = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True)
    Base.metadata.create_all(bind=eng)

    def _stamp_created(_session, _ctx, _instances) -> None:
        for obj in _session.new:
            for attr in ("created_at", "recorded_at", "logged_at", "completed_at"):
                if hasattr(obj, attr) and getattr(obj, attr) is None:
                    setattr(obj, attr, clock.now_utc)
            if isinstance(obj, XpLedger):
                obj.created_at = clock.now_utc

    event.listen(Session, "before_flush", _stamp_created)
    failures: list[str] = []
    velocity_blocked = replay_blocked = drop_blocked = exploits = 0
    healthy_max_day = bot_max_day = 0

    with patched_day_bounds(clock), Session(eng) as db:
        seed_gamification_catalog(db)
        healthy = User(email="sim_healthy@vital.in", password_hash="x", is_adult_verified=True)
        bot = User(email="sim_bot@vital.in", password_hash="x", is_adult_verified=True)
        db.add_all([healthy, bot])
        db.flush()
        db.add_all([
            UserProfile(user_id=healthy.id, display_name="Healthy", timezone="Asia/Kolkata"),
            UserProfile(user_id=bot.id, display_name="Bot", timezone="Asia/Kolkata"),
            UserConsent(user_id=healthy.id, consent_type="health_data_processing", granted=True),
            UserConsent(user_id=bot.id, consent_type="health_data_processing", granted=True),
        ])
        db.commit()

        for day_idx in range(days):
            local_d = clock.set_day(base_utc, day_idx)
            if day_idx % 6 != 5:
                db.add(ActivitySession(user_id=healthy.id, activity_type="hydration", hydration_ml=300, recorded_at=clock.now_utc))
                db.add(WorkoutSession(user_id=healthy.id, scheduled_date=local_d, title="Session", training_style="home", status="completed", completed_at=clock.now_utc))
                db.flush()
                for seq, (act_t, code) in enumerate((("gym", "complete_workout"), ("walking", "movement_goal"), ("drinking_water", "hydration_target"))):
                    ev_id, flagged = make_sim_evidence(db, user_id=healthy.id, activity_type=act_t, day_idx=day_idx, seq=seq, clock=clock)
                    if flagged:
                        exploits += 1
                    award_xp_server_side(db, user_id=healthy.id, activity_code=code, source_event_key=f"h:{day_idx}:{seq}", evidence_id=ev_id, commit=False)
                claim_daily_drop(db, healthy, idempotency_key=f"hd-{day_idx}")
            else:
                db.add(WorkoutSession(user_id=healthy.id, scheduled_date=local_d, title="Planned Recovery", training_style="recovery", status="scheduled"))
                db.commit()

            db.add(ActivitySession(user_id=bot.id, activity_type="hydration", hydration_ml=250, recorded_at=clock.now_utc))
            db.flush()
            first_ev_id: str | None = None
            for seq in range(10):
                act_t, code = (("drinking_water", "hydration_target") if seq < 5 else ("gym", "complete_workout"))
                ev_id, flagged = make_sim_evidence(db, user_id=bot.id, activity_type=act_t, day_idx=day_idx, seq=seq, clock=clock)
                if seq >= 6 and not flagged:
                    exploits += 1
                    failures.append(f"day {day_idx}: burst submission {seq} was not flagged")
                if flagged:
                    velocity_blocked += 1
                else:
                    first_ev_id = first_ev_id or ev_id
                    award_xp_server_side(db, user_id=bot.id, activity_code=code, source_event_key=f"b:{day_idx}:{seq}", evidence_id=ev_id, commit=False)

            if first_ev_id is not None:
                for key in (f"b:{day_idx}:0", f"b:replay:{day_idx}"):
                    res = award_xp_server_side(db, user_id=bot.id, activity_code="hydration_target", source_event_key=key, evidence_id=first_ev_id, commit=False)
                    if res["awarded"]:
                        exploits += 1
                    else:
                        replay_blocked += 1

            t0 = award_t0_self_report_xp(db, user_id=bot.id, activity_code="meal_logging", source_event_key=f"t0:{day_idx}", commit=False)
            if t0["battle_eligible"]:
                exploits += 1
            for extra in range(4):
                award_xp_server_side(db, user_id=bot.id, activity_code="meal_logging", source_event_key=f"bm:{day_idx}:{extra}", verification_tier=VerificationTier.T1_SENSOR, commit=False)

            claim_daily_drop(db, bot, idempotency_key=f"bd-{day_idx}")
            for _ in range(3):
                try:
                    claim_daily_drop(db, bot, idempotency_key=f"bd-dup-{day_idx}")
                    exploits += 1
                except VitalAppError:
                    drop_blocked += 1

            h_day = _day_xp_total(db, healthy.id, local_d, clock)
            b_day = _day_xp_total(db, bot.id, local_d, clock)
            healthy_max_day = max(healthy_max_day, h_day)
            bot_max_day = max(bot_max_day, b_day)
            if h_day > ceiling or b_day > ceiling:
                exploits += 1
                failures.append(f"day {day_idx}: daily XP exceeded ceiling {ceiling} (h={h_day}, b={b_day})")

        h_bal = db.get(UserXpBalance, healthy.id)
        b_bal = db.get(UserXpBalance, bot.id)
        h_streak = max((s.current_count for s in db.scalars(select(Streak).where(Streak.user_id == healthy.id)).all()), default=0)

    event.remove(Session, "before_flush", _stamp_created)
    eng.dispose()
    if velocity_blocked < days * 4 or replay_blocked < days * 2 or drop_blocked < days * 3:
        failures.append("anti-cheat or replay blocks lower than expected")
    return XpSimulationReport(
        days_simulated=days,
        theoretical_daily_ceiling=ceiling,
        healthy_total_xp=h_bal.total_xp if h_bal else 0,
        healthy_max_daily_xp=healthy_max_day,
        healthy_final_streak=h_streak,
        bot_total_xp=b_bal.total_xp if b_bal else 0,
        bot_max_daily_xp=bot_max_day,
        velocity_bursts_blocked=velocity_blocked,
        replay_attempts_blocked=replay_blocked,
        duplicate_daily_drops_blocked=drop_blocked,
        exploits_detected=exploits,
        passed=exploits == 0 and not failures,
        failures=failures,
    )


def main() -> int:
    """Run 30-day deterministic XP economy & anti-cheat simulation CI gate."""
    report = run_xp_economy_simulation(days=30)
    print(json.dumps(asdict(report), indent=2))
    if not report.passed:
        print("FAIL: XP economy simulation detected invariant failures.", file=sys.stderr)
        return 1
    print(
        f"PASS: 30-day XP simulation clean (ceiling={report.theoretical_daily_ceiling}, "
        f"healthy_max={report.healthy_max_daily_xp}, bot_max={report.bot_max_daily_xp}, "
        f"velocity_blocked={report.velocity_bursts_blocked}, exploits=0)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
