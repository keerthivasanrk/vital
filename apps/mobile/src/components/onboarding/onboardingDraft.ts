import {
  ALL_FALSE_CONSENTS,
  type BodyDraft,
  INITIAL_ONBOARDING_STATE,
  type OnboardingFormState,
  type OnboardingStepNumber,
  type ScreeningDraft,
  type UnitSystem,
} from "@/src/components/onboarding/onboardingTypes";
import type { UserMe } from "@/src/lib/api";
import type { DietaryPattern, TrainingModality } from "@/src/lib/copy";

const LBS_PER_KG = 2.2046226218;
const CM_PER_INCH = 2.54;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return round1(lbs / LBS_PER_KG);
}

export function kgToLbs(kg: number): number {
  return round1(kg * LBS_PER_KG);
}

export function ftInToCm(feet: number, inches: number): number {
  return round1((feet * 12 + inches) * CM_PER_INCH);
}

export function cmToFtIn(cm: number): { readonly feet: number; readonly inches: number } {
  const totalInches = Math.max(0, Math.round(cm / CM_PER_INCH));
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

export function inToCm(inches: number): number {
  return round1(inches * CM_PER_INCH);
}

export function cmToIn(cm: number): number {
  return round1(cm / CM_PER_INCH);
}

export function convertBodyUnits(body: BodyDraft, nextUnit: UnitSystem): BodyDraft {
  if (body.unitSystem === nextUnit) return body;
  if (nextUnit === "imperial") {
    const hCm = parseFloat(body.heightCm);
    const wKg = parseFloat(body.weightKg);
    const wstCm = parseFloat(body.waistCm);
    const ftIn = Number.isFinite(hCm) && hCm > 0 ? cmToFtIn(hCm) : null;
    return {
      ...body,
      unitSystem: "imperial",
      heightFt: ftIn ? String(ftIn.feet) : body.heightFt,
      heightIn: ftIn ? String(ftIn.inches) : body.heightIn,
      weightLbs: Number.isFinite(wKg) && wKg > 0 ? String(kgToLbs(wKg)) : body.weightLbs,
      waistIn: Number.isFinite(wstCm) && wstCm > 0 ? String(cmToIn(wstCm)) : "",
    };
  }
  const ft = parseFloat(body.heightFt);
  const inc = parseFloat(body.heightIn) || 0;
  const lbs = parseFloat(body.weightLbs);
  const wIn = parseFloat(body.waistIn);
  return {
    ...body,
    unitSystem: "metric",
    heightCm: Number.isFinite(ft) && ft > 0 ? String(ftInToCm(ft, inc)) : body.heightCm,
    weightKg: Number.isFinite(lbs) && lbs > 0 ? String(lbsToKg(lbs)) : body.weightKg,
    waistCm: Number.isFinite(wIn) && wIn > 0 ? String(inToCm(wIn)) : "",
  };
}

export interface ValidatedBodyMetrics {
  readonly height_cm: number;
  readonly weight_kg: number;
  readonly waist_cm?: number;
  readonly body_fat_pct?: number;
}

export function validateAndBuildBodyMetrics(
  body: BodyDraft
): { readonly ok: true; readonly metrics: ValidatedBodyMetrics } | { readonly ok: false; readonly error: string } {
  const heightCm =
    body.unitSystem === "metric"
      ? parseFloat(body.heightCm)
      : ftInToCm(parseFloat(body.heightFt), parseFloat(body.heightIn) || 0);
  const weightKg =
    body.unitSystem === "metric" ? parseFloat(body.weightKg) : lbsToKg(parseFloat(body.weightLbs));

  if (!Number.isFinite(heightCm) || heightCm <= 80 || heightCm >= 260) {
    return { ok: false, error: "Please enter a valid adult height (81–259 cm)." };
  }
  if (!Number.isFinite(weightKg) || weightKg <= 20 || weightKg >= 400) {
    return { ok: false, error: "Please enter a valid weight (21–399 kg)." };
  }

  const rawWaist = body.unitSystem === "metric" ? body.waistCm.trim() : body.waistIn.trim();
  let waistCm: number | undefined;
  if (rawWaist) {
    const parsedWaist =
      body.unitSystem === "metric" ? parseFloat(rawWaist) : inToCm(parseFloat(rawWaist));
    if (!Number.isFinite(parsedWaist) || parsedWaist <= 30 || parsedWaist >= 250) {
      return { ok: false, error: "Optional waist measurement must be between 31 and 249 cm." };
    }
    waistCm = parsedWaist;
  }

  const rawBf = body.bodyFatPct.trim();
  let bodyFatPct: number | undefined;
  if (rawBf) {
    const parsedBf = parseFloat(rawBf);
    if (!Number.isFinite(parsedBf) || parsedBf < 3 || parsedBf > 70) {
      return { ok: false, error: "Optional body fat % must be between 3 and 70%." };
    }
    bodyFatPct = parsedBf;
  }

  return {
    ok: true,
    metrics: {
      height_cm: round1(heightCm),
      weight_kg: round1(weightKg),
      ...(waistCm !== undefined ? { waist_cm: round1(waistCm) } : {}),
      ...(bodyFatPct !== undefined ? { body_fat_pct: round1(bodyFatPct) } : {}),
    },
  };
}

export function hasConservativeScreeningFlags(screening: ScreeningDraft): boolean {
  return (
    Object.values(screening.parqResponses).some(Boolean) ||
    screening.conditions.length > 0 ||
    screening.pregnancyOrBreastfeeding ||
    screening.injuries.length > 0 ||
    screening.edSafeguardFlag
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function clampStep(raw: number): OnboardingStepNumber {
  if (raw <= 3) return 3;
  if (raw >= 13) return 13;
  return raw as OnboardingStepNumber;
}

export function hydrateOnboardingFromMe(me: UserMe | null): {
  readonly initialStep: OnboardingStepNumber;
  readonly form: OnboardingFormState;
} {
  if (!me) {
    return { initialStep: 3, form: INITIAL_ONBOARDING_STATE };
  }
  const draft = asRecord(me.onboarding_draft);
  const steps = asRecord(draft?.steps);
  const lastStage =
    typeof draft?.last_stage === "number" ? draft.last_stage : me.onboarding_stage ?? 1;
  const initialStep = lastStage >= 3 ? clampStep(lastStage >= 13 ? 13 : lastStage + 1) : 3;

  const goalData = asRecord(asRecord(steps?.goal)?.data);
  const bodyData = asRecord(asRecord(steps?.body_basics)?.data);
  const foodData = asRecord(asRecord(steps?.food_profile)?.data);
  const screeningData = asRecord(asRecord(steps?.health_screening)?.data);
  const consentData = asRecord(asRecord(asRecord(steps?.consents)?.data)?.consents);

  const mods =
    me.modalities && me.modalities.length > 0
      ? (me.modalities as readonly TrainingModality[])
      : INITIAL_ONBOARDING_STATE.modalities;

  return {
    initialStep,
    form: {
      ...INITIAL_ONBOARDING_STATE,
      goal: {
        ...INITIAL_ONBOARDING_STATE.goal,
        ...(typeof goalData?.primary_objective === "string"
          ? { primaryObjective: goalData.primary_objective }
          : {}),
        secondaryObjectives: asStringArray(goalData?.secondary_objectives),
      },
      modalities: mods,
      body: {
        ...INITIAL_ONBOARDING_STATE.body,
        ...(typeof me.height_cm === "number" ? { heightCm: String(me.height_cm) } : {}),
        ...(typeof bodyData?.weight_kg === "number" ? { weightKg: String(bodyData.weight_kg) } : {}),
        preferNotToSay: bodyData?.prefer_not_to_say === true,
        hideWeightTrends: Boolean(me.hide_weight_trends),
      },
      food: {
        ...INITIAL_ONBOARDING_STATE.food,
        ...(typeof me.dietary_pattern === "string"
          ? { dietaryPattern: me.dietary_pattern as DietaryPattern }
          : {}),
        ...(foodData?.dietary_restrictions
          ? { restrictions: asStringArray(foodData.dietary_restrictions) }
          : {}),
      },
      screening: {
        ...INITIAL_ONBOARDING_STATE.screening,
        noNumbersMode: Boolean(me.no_numbers_mode ?? screeningData?.no_numbers_mode),
        edSafeguardFlag: Boolean(screeningData?.ed_safeguard_flag),
        pregnancyOrBreastfeeding: Boolean(screeningData?.pregnancy_or_breastfeeding),
      },
      consents: consentData
        ? {
            photo_analysis: consentData.photo_analysis === true,
            ai_personalization: consentData.ai_personalization === true,
            sensor_health_sync: consentData.sensor_health_sync === true,
            analytics_telemetry: consentData.analytics_telemetry === true,
            marketing_updates: consentData.marketing_updates === true,
          }
        : ALL_FALSE_CONSENTS,
    },
  };
}
