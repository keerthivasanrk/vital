"""DPDP Act 2023 cascading PII erasure, storage closure, and account deactivation."""

from typing import Any

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.outbox import IdempotencyKey, record_audit
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    PersonalRecord,
    WorkoutPlan,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.models_recovery import (
    HydrationPreset,
    ReadinessCheckin,
    RecoverySession,
    SleepLog,
    WearableSyncEvent,
)
from app.modules.gamification.models import (
    ChallengeMember,
    ChallengeResult,
    Streak,
    UserAchievement,
    UserXpBalance,
    XpLedger,
)
from app.modules.health.models import (
    HealthMeasurement,
    HealthMetric,
    HealthTarget,
    ProgressRecord,
    UserGoal,
    UserGoalHistory,
    UserHealthScreening,
)
from app.modules.identity.models import (
    RefreshToken,
    User,
    UserConsent,
    UserDevice,
    UserPreference,
    UserProfile,
    UserSettings,
)
from app.modules.identity.models_security import AuthChallenge, UserMfaFactor, UserPasskey
from app.modules.nutrition.models import (
    Food,
    FoodErrorReport,
    Meal,
    MealPlan,
    MealPlanItem,
    NutritionChallengeLog,
    Recipe,
    RecipeIngredient,
    SupplementAndFastingLog,
    UserFoodCorrection,
    UserUtensilPreset,
)
from app.modules.platform.dpdp_analytics import erase_user_analytics_data
from app.modules.platform.dpdp_erasure_coach import erase_coach_and_vita_data
from app.modules.platform.dpdp_erasure_gamification import (
    erase_gamification_and_notifications_v2_data,
)
from app.modules.platform.dpdp_erasure_marketplace import (
    erase_marketplace_and_anonymize_financials,
)
from app.modules.platform.dpdp_erasure_social import erase_social_and_gamification_v2_data
from app.modules.platform.dpdp_erasure_storage import (
    purge_derived_and_redact_audit,
    purge_user_storage_objects,
)
from app.modules.platform.models import (
    AccountDeletionJob,
    DataExportJob,
    Notification,
    NotificationPreference,
    ScheduledTask,
    Subscription,
)
from app.modules.verification.models import (
    ActivityEvidence,
    CaptureSession,
    FraudSignal,
    VerificationResult,
)


def _erase_nutrition_and_verification(db: Session, user_id: str) -> None:
    ev_ids = db.scalars(select(ActivityEvidence.id).where(ActivityEvidence.user_id == user_id)).all()
    if ev_ids:
        db.execute(delete(VerificationResult).where(VerificationResult.evidence_id.in_(ev_ids)))
    db.execute(delete(FraudSignal).where(FraudSignal.user_id == user_id))
    db.execute(delete(ActivityEvidence).where(ActivityEvidence.user_id == user_id))
    db.execute(delete(CaptureSession).where(CaptureSession.user_id == user_id))

    for meal in db.scalars(select(Meal).where(Meal.user_id == user_id)).all():
        db.delete(meal)
    for recipe in db.scalars(select(Recipe).where(Recipe.user_id == user_id)).all():
        db.delete(recipe)
    ws_ids = db.scalars(select(WorkoutSession.id).where(WorkoutSession.user_id == user_id)).all()
    if ws_ids:
        db.execute(delete(WorkoutSet).where(WorkoutSet.session_id.in_(ws_ids)))
    db.execute(delete(WorkoutSession).where(WorkoutSession.user_id == user_id))
    db.flush()

    plan_ids = db.scalars(select(MealPlan.id).where(MealPlan.user_id == user_id)).all()
    if plan_ids:
        db.execute(delete(MealPlanItem).where(MealPlanItem.meal_plan_id.in_(plan_ids)))
    db.execute(delete(MealPlan).where(MealPlan.user_id == user_id))
    db.execute(delete(FoodErrorReport).where(FoodErrorReport.reporter_user_id == user_id))

    for food in db.scalars(select(Food).where(Food.created_by_user_id == user_id)).all():
        referenced = db.scalar(
            select(RecipeIngredient.id).where(RecipeIngredient.food_id == food.id).limit(1)
        )
        if food.moderation_status != "approved" and referenced is None:
            db.delete(food)
        else:
            food.created_by_user_id = None
    db.flush()


def delete_user_account_dpdp(
    db: Session,
    user: User,
    reason: str | None = None,
    *,
    step_up_verified: bool = False,
    deletion_job: AccountDeletionJob | None = None,
) -> dict[str, Any]:
    """Purge PII, security factors, derived records, and storage assets while keeping tax records."""
    now = utcnow()
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    username = profile.username if profile is not None else None
    storage_objects_deleted = purge_user_storage_objects(db, user.id)
    derived_records_purged = purge_derived_and_redact_audit(db, user, username=username)

    _erase_nutrition_and_verification(db, user.id)

    challenge_conds = [AuthChallenge.user_id == user.id]
    if user.email:
        challenge_conds.append(AuthChallenge.target_identifier == user.email.lower())
    if user.phone:
        challenge_conds.append(AuthChallenge.target_identifier == user.phone)
    ch_res = db.execute(delete(AuthChallenge).where(or_(*challenge_conds)))
    derived_records_purged += int(ch_res.rowcount or 0)

    for derived_model in (HealthMetric, HealthTarget, ProgressRecord, WearableSyncEvent):
        res = db.execute(delete(derived_model).where(derived_model.user_id == user.id))
        derived_records_purged += int(res.rowcount or 0)

    for model in (
        UserFoodCorrection, UserUtensilPreset, NutritionChallengeLog, SupplementAndFastingLog,
        WorkoutPlan, ActivitySession, PersonalRecord, DailyScheduleItem,
        HydrationPreset, SleepLog, ReadinessCheckin, RecoverySession,
        HealthMeasurement, UserHealthScreening, UserGoal, UserGoalHistory,
        XpLedger, UserXpBalance, UserAchievement, Streak, ChallengeMember, ChallengeResult,
        Notification, NotificationPreference, ScheduledTask, Subscription, DataExportJob,
        IdempotencyKey, UserMfaFactor, UserPasskey,
        UserProfile, UserPreference, UserSettings, UserConsent, UserDevice, RefreshToken,
    ):
        db.execute(delete(model).where(model.user_id == user.id))

    erase_coach_and_vita_data(db, user.id)
    erase_social_and_gamification_v2_data(db, user.id)
    derived_records_purged += erase_gamification_and_notifications_v2_data(db, user.id)
    derived_records_purged += erase_user_analytics_data(db, user.id)
    retention_notice = erase_marketplace_and_anonymize_financials(db, user.id)

    db.expire(user, ["profile", "preferences", "settings"])
    user.is_active = False
    user.deleted_at = now
    user.email = f"deleted_{user.id}@deleted.vital.local" if user.email else None
    user.phone = None
    user.external_subject_id = None
    user.failed_login_attempts = 0
    user.locked_until = None

    if deletion_job is not None:
        deletion_job.status = "completed"
        deletion_job.reason = None
        deletion_job.purged_at = now
        deletion_job.storage_objects_deleted = storage_objects_deleted
        deletion_job.derived_records_purged = derived_records_purged
        deletion_job.step_up_verified = bool(deletion_job.step_up_verified or step_up_verified)
        job = deletion_job
    else:
        for open_job in db.scalars(
            select(AccountDeletionJob).where(
                AccountDeletionJob.user_id == user.id,
                AccountDeletionJob.status == "scheduled",
            )
        ).all():
            open_job.status = "cancelled"
            open_job.cancelled_at = now
        job = AccountDeletionJob(
            user_id=user.id,
            status="completed",
            reason=None,
            purged_at=now,
            storage_objects_deleted=storage_objects_deleted,
            derived_records_purged=derived_records_purged,
            step_up_verified=step_up_verified,
        )
        db.add(job)
    record_audit(
        db,
        actor_user_id=user.id,
        action="DPDP_ACCOUNT_DELETED",
        target_type="user",
        target_id=user.id,
        details={
            "summary": "USER_ERASED",
            "reason_recorded": bool(reason and reason.strip()),
            "retention_notice": retention_notice,
            "storage_objects_deleted": storage_objects_deleted,
            "derived_records_purged": derived_records_purged,
            "step_up_verified": bool(job.step_up_verified),
        },
    )
    db.commit()
    return {
        "deletion_job_id": job.id,
        "status": "completed",
        "retention_notice": retention_notice,
        "storage_objects_deleted": storage_objects_deleted,
        "derived_records_purged": derived_records_purged,
        "step_up_verified": bool(job.step_up_verified),
        "purged_at": format_utc_iso(now),
    }
