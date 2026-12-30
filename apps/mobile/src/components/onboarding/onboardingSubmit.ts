import { validateAndBuildBodyMetrics } from "@/src/components/onboarding/onboardingDraft";
import {
  ALL_FALSE_CONSENTS,
  type OnboardingFormState,
  type OnboardingStepNumber,
  type OptionalConsentKey,
} from "@/src/components/onboarding/onboardingTypes";
import { vitalClient } from "@/src/lib/api";
import { setTelemetryConsent } from "@/src/lib/telemetry";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const OPTIONAL_CONSENT_KEYS: readonly OptionalConsentKey[] = [
  "photo_analysis",
  "ai_personalization",
  "sensor_health_sync",
  "analytics_telemetry",
  "marketing_updates",
];

export function validateStepBeforeSubmit(
  step: OnboardingStepNumber,
  form: OnboardingFormState,
  skipped: boolean
): string | null {
  if (skipped) return null;
  if (step === 5 && !form.body.preferNotToSay) {
    const checked = validateAndBuildBodyMetrics(form.body);
    return checked.ok ? null : checked.error;
  }
  if (
    step === 9 &&
    (!TIME_PATTERN.test(form.reminders.quietHoursStart.trim()) ||
      !TIME_PATTERN.test(form.reminders.quietHoursEnd.trim()))
  ) {
    return "Enter quiet hours in 24-hour HH:MM format (e.g. 22:30 and 07:00).";
  }
  return null;
}

export async function submitOnboardingStepToApi(
  step: OnboardingStepNumber,
  form: OnboardingFormState,
  skipped: boolean
): Promise<void> {
  if (step === 3) {
    await vitalClient.submitOnboardingStage(
      3,
      skipped
        ? {}
        : {
            primary_objective: form.goal.primaryObjective,
            secondary_objectives: form.goal.secondaryObjectives,
            experience_level: form.goal.experienceLevel,
          },
      { stepKey: "goal", skipped, finalize: false }
    );
    return;
  }

  if (step === 4) {
    await vitalClient.submitOnboardingStage(
      4,
      { modalities: skipped ? [] : form.modalities },
      { stepKey: "modalities", skipped, finalize: false }
    );
    return;
  }

  if (step === 5) {
    const preferQual = skipped || form.body.preferNotToSay;
    const metrics = preferQual ? null : validateAndBuildBodyMetrics(form.body);
    if (metrics && !metrics.ok) throw new Error(metrics.error);
    const data = preferQual
      ? {
          prefer_not_to_say: true,
          biological_sex: form.body.biologicalSex,
          units_system: form.body.unitSystem,
          hide_weight_trends: form.body.hideWeightTrends,
          activity_level: form.lifestyle.activityLevel,
        }
      : {
          ...(metrics && metrics.ok ? metrics.metrics : {}),
          biological_sex: form.body.biologicalSex,
          units_system: form.body.unitSystem,
          hide_weight_trends: form.body.hideWeightTrends,
          activity_level: form.lifestyle.activityLevel,
        };
    await vitalClient.submitOnboardingStage(5, data, {
      stepKey: "body_basics",
      skipped,
      finalize: false,
    });
    return;
  }

  if (step === 6) {
    await vitalClient.submitOnboardingStage(
      6,
      skipped
        ? {}
        : {
            work_schedule: form.lifestyle.workSchedule,
            activity_level: form.lifestyle.activityLevel,
            wake_time: form.lifestyle.wakeTime,
            sleep_time: form.lifestyle.sleepTime,
            available_workout_minutes: form.lifestyle.workoutMinutes,
            home_equipment: form.lifestyle.homeEquipment,
            training_preferences: { weekly_days: form.lifestyle.weeklyDays },
          },
      { stepKey: "lifestyle", skipped, finalize: false }
    );
    return;
  }

  if (step === 7) {
    await vitalClient.submitOnboardingStage(
      7,
      skipped
        ? {}
        : {
            dietary_pattern: form.food.dietaryPattern,
            dietary_restrictions: form.food.restrictions,
            food_preferences: [...form.food.cuisines, ...form.food.fastingDays],
            cooking_availability: form.food.cookingAvailability,
            typical_meal_times: { meals_per_day: String(form.food.mealsPerDay) },
          },
      { stepKey: "food_profile", skipped, finalize: false }
    );
    return;
  }

  if (step === 8) {
    const parqFlagged = Object.values(form.screening.parqResponses).some(Boolean);
    if (!skipped) {
      await vitalClient.submitScreening({
        parq_responses: form.screening.parqResponses,
        parq_flagged: parqFlagged,
        conditions: form.screening.conditions,
        pregnancy_or_breastfeeding: form.screening.pregnancyOrBreastfeeding,
        injuries: form.screening.injuries,
        ed_safeguard_flag: form.screening.edSafeguardFlag,
        apply_no_numbers_suggestion: form.screening.noNumbersMode,
      });
    }
    await vitalClient.submitOnboardingStage(
      8,
      skipped
        ? { no_numbers_mode: form.screening.noNumbersMode }
        : {
            parq_responses: form.screening.parqResponses,
            parq_flagged: parqFlagged,
            conditions: form.screening.conditions,
            pregnancy_or_breastfeeding: form.screening.pregnancyOrBreastfeeding,
            injuries: form.screening.injuries,
            ed_safeguard_flag: form.screening.edSafeguardFlag,
            no_numbers_mode: form.screening.noNumbersMode,
          },
      { stepKey: "health_screening", skipped, finalize: false }
    );
    return;
  }

  if (step === 9) {
    await vitalClient.submitOnboardingStage(
      9,
      skipped
        ? {}
        : {
            notification_tone: form.reminders.notificationTone,
            daily_reminder_cap: form.reminders.dailyReminderCap,
            quiet_hours_start: form.reminders.quietHoursStart.trim(),
            quiet_hours_end: form.reminders.quietHoursEnd.trim(),
            workout_reminders: form.reminders.workoutReminders,
            meal_reminders: form.reminders.mealReminders,
            hydration_reminders: form.reminders.hydrationReminders,
            social_notifications: form.reminders.socialNotifications,
          },
      { stepKey: "reminders", skipped, finalize: false }
    );
    return;
  }

  if (step === 10) {
    const nextConsents = skipped ? ALL_FALSE_CONSENTS : form.consents;
    for (const consentKey of OPTIONAL_CONSENT_KEYS) {
      await vitalClient.updateConsents(consentKey, nextConsents[consentKey]);
    }
    setTelemetryConsent(nextConsents.analytics_telemetry);
    await vitalClient.submitOnboardingStage(
      10,
      { consents: nextConsents },
      { stepKey: "consents", skipped: false, finalize: false }
    );
    return;
  }

  if (step === 11) {
    await vitalClient.submitOnboardingStage(
      11,
      { plan_reviewed: true },
      { stepKey: "plan_reveal", skipped: false, finalize: false }
    );
    return;
  }

  if (step === 12) {
    await vitalClient.submitOnboardingStage(
      12,
      skipped ? {} : { ...form.permissions },
      { stepKey: "permissions", skipped, finalize: false }
    );
  }
}
