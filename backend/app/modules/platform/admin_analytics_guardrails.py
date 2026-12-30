"""SQL queries for Phase 10 Admin activation funnels and ethical guardrail KPIs."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.coach.models import VitaAiInvocationLog, VitaSafetyEscalation
from app.modules.marketplace.models import Enrollment
from app.modules.platform.admin_analytics_queries import (
    ActivityAggregate,
    UserCohortRow,
    pct,
)
from app.modules.platform.models import NotificationPreference, Subscription
from app.modules.platform.models_analytics import WellbeingPulse
from app.modules.platform.schemas_analytics import FunnelMetrics, GuardrailMetrics
from app.modules.social.models import Post, Report


def compute_funnel_metrics(
    db: Session,
    users: list[UserCohortRow],
    valid_user_ids: set[str],
    activity: ActivityAggregate,
) -> FunnelMetrics:
    """Compute activation and conversion funnel counts and percentages."""
    reg_count = len(users)
    onboarded_count = sum(1 for u in users if u.onboarding_completed)
    meal_count = len(activity.first_meal_users)
    workout_count = len(activity.first_workout_users)

    coach_enrolled = {
        uid
        for uid in db.scalars(
            select(Enrollment.client_user_id).where(
                Enrollment.client_user_id.is_not(None),
                Enrollment.status.in_(("active", "completed")),
            )
        ).all()
        if uid is not None and uid in valid_user_ids
    }
    paid_users = {
        uid
        for uid in db.scalars(
            select(Subscription.user_id).where(
                Subscription.plan_code != "free",
                Subscription.status.in_(("active", "trialing", "grace_period")),
            )
        ).all()
        if uid in valid_user_ids
    }
    return FunnelMetrics(
        registered_users=reg_count,
        onboarded_users=onboarded_count,
        first_meal_users=meal_count,
        first_workout_users=workout_count,
        coach_enrolled_users=len(coach_enrolled),
        paid_users=len(paid_users),
        onboarding_pct=pct(onboarded_count, reg_count),
        activation_meal_pct=pct(meal_count, reg_count),
        activation_workout_pct=pct(workout_count, reg_count),
        paid_conversion_pct=pct(len(paid_users), reg_count),
    )


def compute_guardrail_metrics(
    db: Session,
    *,
    valid_user_ids: set[str],
    active_healthy_users_7d: int,
    active_registered_users: int,
) -> GuardrailMetrics:
    """Compute opt-out, moderation report, refund, safety, AI cost, and wellbeing guardrails."""
    opted_out_rows = db.scalars(
        select(NotificationPreference.user_id).where(
            or_(
                NotificationPreference.push_enabled.is_(False),
                NotificationPreference.daily_cap <= 0,
            )
        )
    ).all()
    opted_out = len({uid for uid in opted_out_rows if uid in valid_user_ids})

    total_reports = int(db.scalar(select(func.count(Report.id))) or 0)
    total_posts = int(db.scalar(select(func.count(Post.id))) or 0)

    settled_enr = int(
        db.scalar(
            select(func.count(Enrollment.id)).where(
                Enrollment.status.in_(("active", "completed", "refunded"))
            )
        )
        or 0
    )
    refunded_enr = int(
        db.scalar(select(func.count(Enrollment.id)).where(Enrollment.status == "refunded")) or 0
    )
    escalations_total = int(db.scalar(select(func.count(VitaSafetyEscalation.id))) or 0)

    total_ai_cost = float(
        db.scalar(select(func.coalesce(func.sum(VitaAiInvocationLog.estimated_cost_usd), 0.0)))
        or 0.0
    )
    distinct_ai_users = int(
        db.scalar(
            select(func.count(func.distinct(VitaAiInvocationLog.user_id))).where(
                VitaAiInvocationLog.user_id.is_not(None)
            )
        )
        or 0
    )
    ai_denom = active_healthy_users_7d or distinct_ai_users or active_registered_users
    ai_cost_per_user = round(total_ai_cost / ai_denom, 6) if ai_denom > 0 else 0.0

    pulse_row = db.execute(
        select(
            func.count(WellbeingPulse.id),
            func.avg(WellbeingPulse.energy_score),
            func.avg(WellbeingPulse.calmness_score),
        )
    ).one()
    pulse_count = int(pulse_row[0] or 0)
    avg_energy = round(float(pulse_row[1]), 2) if pulse_count > 0 and pulse_row[1] is not None else 0.0
    avg_calmness = (
        round(float(pulse_row[2]), 2) if pulse_count > 0 and pulse_row[2] is not None else 0.0
    )

    return GuardrailMetrics(
        notification_opt_out_rate_pct=pct(opted_out, len(valid_user_ids)),
        moderation_report_rate_pct=pct(total_reports, total_posts),
        enrollment_refund_rate_pct=pct(refunded_enr, settled_enr),
        safety_escalations_total=escalations_total,
        ai_cost_per_active_user_usd=ai_cost_per_user,
        wellbeing_pulse_count=pulse_count,
        wellbeing_avg_energy=avg_energy,
        wellbeing_avg_calmness=avg_calmness,
    )
