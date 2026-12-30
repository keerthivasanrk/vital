"""Central model registry ensuring all SQLAlchemy tables are imported for Alembic and metadata creation."""

from app.core.database import Base
from app.core.feature_flags import FeatureFlag
from app.core.outbox import AuditLog, IdempotencyKey, OutboxEvent
from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
    VitaActionPreview,
    VitaAiInvocationLog,
    VitaRagChunk,
    VitaSafetyEscalation,
)
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    Exercise,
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
    Achievement,
    Challenge,
    ChallengeInvite,
    ChallengeMember,
    ChallengeResult,
    LeaderboardSnapshot,
    Reward,
    Streak,
    UserAchievement,
    UserXpBalance,
    XpLedger,
)
from app.modules.gamification.models_v2 import (
    DailyDropClaim,
    FlexCardExport,
    LeagueStanding,
    Season,
    UserReward,
)
from app.modules.health.models import (
    HealthMeasurement,
    HealthMetric,
    HealthTarget,
    ProgressRecord,
    SourceRegistry,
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
from app.modules.identity.models_security import (
    AuthChallenge,
    UserMfaFactor,
    UserPasskey,
)
from app.modules.marketplace.models import (
    CoachCredential,
    CoachMessageMeta,
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
    OfferPrice,
    Review,
)
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.nutrition.models import (
    CookingYieldFactor,
    Food,
    FoodAlias,
    FoodErrorReport,
    FoodNutrient,
    FoodSource,
    Meal,
    MealItem,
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
    PaymentTransaction,
    ScheduledTask,
    Subscription,
    WebhookEvent,
)
from app.modules.platform.models_analytics import (
    ReleaseRolloutRecord,
    TelemetryEvent,
    WellbeingPulse,
)
from app.modules.platform.models_billing import Entitlement, PaymentEvent, Plan
from app.modules.platform.models_notifications import NotificationDeliveryLog
from app.modules.social.models import (
    Comment,
    Community,
    CommunityMember,
    Follow,
    Friendship,
    InboxConversation,
    InboxMessage,
    InboxParticipant,
    Post,
    PostMedia,
    Reaction,
    Report,
    SavedPost,
    Story,
    UserBlock,
)
from app.modules.social.models_v2 import (
    CrewSprint,
    CrewSprintScore,
    InboxMessageReaction,
    ModerationAppeal,
    SocialInvite,
    StoryView,
    UserMute,
)
from app.modules.verification.models import (
    ActivityEvidence,
    CaptureSession,
    FraudSignal,
    VerificationResult,
)

__all__ = ["Base"]

