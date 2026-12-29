import type {
  CoachConsentScope,
  CoachVerificationStatus,
  MarketplaceBillingRail,
  MarketplaceOfferType,
  SubscriptionStatus,
} from "@/src/lib/api/types";

export const OFFER_TYPE_LABELS: Readonly<Record<MarketplaceOfferType, string>> = {
  coach_pass: "1:1 Coach Pass",
  crew: "Crew Coaching",
  blueprint: "Blueprint",
  sprint: "Habit Sprint",
  session: "1:1 Session",
};

export const BILLING_RAIL_LABELS: Readonly<Record<MarketplaceBillingRail, string>> = {
  revenuecat_iap: "App Store / Play IAP (RevenueCat)",
  razorpay_subscriptions: "Razorpay Subscriptions (INR / UPI)",
  razorpay_route: "Razorpay Route (INR / UPI)",
  google_play_ucb: "Google Play Billing (UCB)",
};

export const COACH_VERIFICATION_LABELS: Readonly<
  Record<CoachVerificationStatus | "unverified", string>
> = {
  pending: "Pending Review",
  verified: "Verified Coach",
  rejected: "Needs Attention",
  suspended: "Paused",
  unverified: "Not Verified",
};

export const CONSENT_SCOPE_LABELS: Readonly<Record<CoachConsentScope, string>> = {
  meals: "Meals & Nutrition",
  workouts: "Workouts & Activity",
  measurements: "Measurements",
  checkins: "Sleep & Check-Ins",
};

export const SUBSCRIPTION_STATUS_LABELS: Readonly<Record<SubscriptionStatus, string>> = {
  active: "Active",
  trialing: "Trial",
  grace_period: "Grace Period",
  cancelled: "Cancels at Period End",
  expired: "Free Tier Active",
  refunded: "Refunded",
  past_due: "Payment Attention",
};

export const BILLING_PERIOD_LABELS: Readonly<Record<string, string>> = {
  forever: "Forever",
  monthly: "Monthly",
  annual: "Annual",
  one_time: "One-Time",
  weekly: "Weekly",
  program: "Program",
  quarterly: "Quarterly",
};

export const ENROLLMENT_STATUS_LABELS: Readonly<Record<string, string>> = {
  pending_payment: "Awaiting Confirmation",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const CONSENT_GRANT_STATUS_LABELS: Readonly<Record<string, string>> = {
  inactive: "Not Shared Yet",
  active: "Sharing Active",
  revoked: "Revoked",
  expired: "Expired",
  none: "Not Shared Yet",
};

export const BILLING_PROVIDER_LABELS: Readonly<Record<string, string>> = {
  sandbox: "Sandbox Test Mode",
  razorpay: "Razorpay (INR / UPI)",
  revenuecat: "Store IAP (RevenueCat)",
  internal: "VITAL Core",
  dual: "Razorpay & Store IAP",
};

export const COACH_LANGUAGE_LABELS: Readonly<Record<string, string>> = {
  en: "English",
  hi: "Hindi",
  ta: "Tamil",
};

export const COACH_SPECIALTY_LABELS: Readonly<Record<string, string>> = {
  strength: "Strength",
  running: "Running",
  yoga: "Yoga",
  nutrition: "Nutrition",
  fat_loss: "Sustainable Fat Loss",
  sustainable_fat_loss: "Sustainable Fat Loss",
  calisthenics: "Calisthenics",
  mobility: "Mobility",
  indian_meals: "Indian Meals",
  medical_nutrition_therapy: "Clinical Nutrition (MNT)",
  general_fitness: "General Fitness",
};

export const PAYOUT_STATUS_LABELS: Readonly<Record<string, string>> = {
  pending: "Scheduled (T+7)",
  held: "On Hold",
  settled: "Settled",
  voided: "Voided",
};

export const INVOICE_STATUS_LABELS: Readonly<Record<string, string>> = {
  issued: "Issued",
  paid: "Paid",
  draft: "Draft",
  void: "Voided",
  voided: "Voided",
};

export const PROGRAM_PLAN_KIND_LABELS: Readonly<Record<string, string>> = {
  workout: "Workout",
  meal: "Nutrition",
  habit: "Habit",
  hybrid: "Hybrid",
};

export const COACH_ASSIST_FOCUS_LABELS: Readonly<Record<string, string>> = {
  overall: "Overall",
  workouts: "Workouts",
  meals: "Meals",
  recovery: "Recovery",
};

export const CREDENTIAL_TYPE_LABELS: Readonly<Record<string, string>> = {
  cpt: "Personal Trainer (CPT)",
  dietitian: "Registered Dietitian",
  registered_dietitian: "Registered Dietitian",
  clinical_dietitian: "Clinical Dietitian",
  nutritionist: "Nutritionist",
  yoga_ryt: "Yoga Teacher (RYT)",
  strength_coach: "Strength Coach",
  running_coach: "Running Coach",
};

export const COACH_MESSAGE_KIND_LABELS: Readonly<Record<string, string>> = {
  check_in: "Check-In",
  program_push: "Program Proposal",
  vita_assist_draft: "VITA Coach Assist Draft",
  feedback: "Feedback",
};

function createPhase8Formatter(
  labels: Readonly<Record<string, string>>,
  aliases?: Readonly<Record<string, string>>
): (value: string) => string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(labels)) {
    map.set(k, v);
    map.set(k.toLowerCase(), v);
  }
  if (aliases) {
    for (const [k, v] of Object.entries(aliases)) {
      map.set(k, v);
      map.set(k.toLowerCase(), v);
    }
  }
  return (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) return "";
    return (
      map.get(trimmed) ??
      map.get(trimmed.toLowerCase()) ??
      trimmed.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    );
  };
}

export const formatOfferType = createPhase8Formatter(OFFER_TYPE_LABELS);
export const formatBillingRail = createPhase8Formatter(BILLING_RAIL_LABELS);
export const formatCoachVerification = createPhase8Formatter(COACH_VERIFICATION_LABELS);
export const formatConsentScope = createPhase8Formatter(CONSENT_SCOPE_LABELS);
export const formatSubscriptionStatus = createPhase8Formatter(SUBSCRIPTION_STATUS_LABELS);
export const formatBillingPeriod = createPhase8Formatter(BILLING_PERIOD_LABELS);
export const formatEnrollmentStatus = createPhase8Formatter(ENROLLMENT_STATUS_LABELS);
export const formatConsentGrantStatus = createPhase8Formatter(CONSENT_GRANT_STATUS_LABELS);
export const formatBillingProvider = createPhase8Formatter(BILLING_PROVIDER_LABELS);
export const formatCoachLanguage = createPhase8Formatter(COACH_LANGUAGE_LABELS);
export const formatCoachSpecialty = createPhase8Formatter(COACH_SPECIALTY_LABELS);
export const formatPayoutStatus = createPhase8Formatter(PAYOUT_STATUS_LABELS);
export const formatInvoiceStatus = createPhase8Formatter(INVOICE_STATUS_LABELS);
export const formatProgramPlanKind = createPhase8Formatter(PROGRAM_PLAN_KIND_LABELS);
export const formatCoachAssistFocus = createPhase8Formatter(COACH_ASSIST_FOCUS_LABELS);
export const formatCredentialType = createPhase8Formatter(CREDENTIAL_TYPE_LABELS);
export const formatCoachMessageKind = createPhase8Formatter(COACH_MESSAGE_KIND_LABELS);
