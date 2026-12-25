"""DPDP Act 2023 cascading PII erasure and account deactivation."""

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.outbox import IdempotencyKey, record_audit
from app.core.storage import storage
from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
)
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
from app.modules.platform.models import (
    AccountDeletionJob,
    DataExportJob,
    Notification,
    NotificationPreference,
    ScheduledTask,
    Subscription,
)
from app.modules.social.models import (
    Comment,
    CommunityMember,
    Follow,
    Friendship,
    InboxMessage,
    InboxParticipant,
    Post,
    Reaction,
    SavedPost,
    Story,
    UserBlock,
)
from app.modules.verification.models import (
    ActivityEvidence,
    CaptureSession,
    FraudSignal,
    VerificationResult,
)


def delete_user_account_dpdp(
    db: Session, user: User, reason: str | None = None
) -> dict[str, str]:
    """Purge PII and user-owned records across all domain tables while preserving deletion audit."""
    now = utcnow()
    ev_rows = db.scalars(select(ActivityEvidence).where(ActivityEvidence.user_id == user.id)).all()
    ev_ids = [ev.id for ev in ev_rows]
    for ev in ev_rows:
        storage.delete_object(bucket=ev.storage_bucket, key=ev.storage_key)

    if ev_ids:
        db.execute(delete(VerificationResult).where(VerificationResult.evidence_id.in_(ev_ids)))
    db.execute(delete(FraudSignal).where(FraudSignal.user_id == user.id))
    db.execute(delete(ActivityEvidence).where(ActivityEvidence.user_id == user.id))
    db.execute(delete(CaptureSession).where(CaptureSession.user_id == user.id))

    for meal in db.scalars(select(Meal).where(Meal.user_id == user.id)).all():
        db.delete(meal)
    for recipe in db.scalars(select(Recipe).where(Recipe.user_id == user.id)).all():
        db.delete(recipe)
    ws_ids = db.scalars(select(WorkoutSession.id).where(WorkoutSession.user_id == user.id)).all()
    if ws_ids:
        db.execute(delete(WorkoutSet).where(WorkoutSet.session_id.in_(ws_ids)))
    db.execute(delete(WorkoutSession).where(WorkoutSession.user_id == user.id))
    for post in db.scalars(select(Post).where(Post.user_id == user.id)).all():
        db.delete(post)
    db.flush()

    plan_ids = db.scalars(select(MealPlan.id).where(MealPlan.user_id == user.id)).all()
    if plan_ids:
        db.execute(delete(MealPlanItem).where(MealPlanItem.meal_plan_id.in_(plan_ids)))
    db.execute(delete(MealPlan).where(MealPlan.user_id == user.id))
    db.execute(delete(FoodErrorReport).where(FoodErrorReport.reporter_user_id == user.id))

    for food in db.scalars(select(Food).where(Food.created_by_user_id == user.id)).all():
        referenced = db.scalar(
            select(RecipeIngredient.id).where(RecipeIngredient.food_id == food.id).limit(1)
        )
        if food.moderation_status != "approved" and referenced is None:
            db.delete(food)
        else:
            food.created_by_user_id = None
    db.flush()

    db.execute(
        delete(Friendship).where(
            or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id)
        )
    )
    db.execute(
        delete(Follow).where(
            or_(Follow.follower_id == user.id, Follow.followee_id == user.id)
        )
    )
    db.execute(
        delete(UserBlock).where(
            or_(UserBlock.blocker_user_id == user.id, UserBlock.blocked_user_id == user.id)
        )
    )
    db.execute(delete(InboxMessage).where(InboxMessage.sender_user_id == user.id))

    for model in (
        UserFoodCorrection,
        UserUtensilPreset,
        NutritionChallengeLog,
        SupplementAndFastingLog,
        WorkoutPlan,
        ActivitySession,
        PersonalRecord,
        DailyScheduleItem,
        HydrationPreset,
        SleepLog,
        ReadinessCheckin,
        RecoverySession,
        WearableSyncEvent,
        HealthMeasurement,
        HealthMetric,
        HealthTarget,
        UserHealthScreening,
        UserGoal,
        UserGoalHistory,
        ProgressRecord,
        RecommendationOutcome,
        Recommendation,
        CoachMessage,
        CoachSession,
        CoachMemory,
        XpLedger,
        UserXpBalance,
        UserAchievement,
        Streak,
        ChallengeMember,
        ChallengeResult,
        Comment,
        Reaction,
        SavedPost,
        Story,
        CommunityMember,
        InboxParticipant,
        Notification,
        NotificationPreference,
        ScheduledTask,
        Subscription,
        DataExportJob,
        IdempotencyKey,
        UserProfile,
        UserPreference,
        UserSettings,
        UserConsent,
        UserDevice,
        RefreshToken,
    ):
        db.execute(delete(model).where(model.user_id == user.id))

    db.expire(user, ["profile", "preferences", "settings"])
    user.is_active = False
    user.deleted_at = now
    user.email = f"deleted_{user.id}@deleted.vital.local" if user.email else None
    user.phone = None

    job = AccountDeletionJob(user_id=user.id, status="completed", reason=reason)
    db.add(job)
    record_audit(
        db,
        actor_user_id=user.id,
        action="DPDP_ACCOUNT_DELETED",
        target_type="user",
        target_id=user.id,
        details={"reason": reason},
    )
    db.commit()
    return {"deletion_job_id": job.id, "status": "completed"}
