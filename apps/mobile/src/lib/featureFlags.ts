import { vitalClient } from "@/src/lib/api";

export interface FeatureFlags {
  readonly photo_food_estimation: boolean;
  readonly demo_food_provider: boolean;
  readonly vita_voice: boolean;
  readonly self_serve_plan_activation: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  photo_food_estimation: true,
  demo_food_provider: false,
  vita_voice: true,
  self_serve_plan_activation: false,
};

export function resolveFeatureFlags(
  rawFlags?: Readonly<Record<string, boolean>> | null
): FeatureFlags {
  if (!rawFlags) return DEFAULT_FEATURE_FLAGS;
  return {
    photo_food_estimation:
      typeof rawFlags.photo_food_estimation === "boolean"
        ? rawFlags.photo_food_estimation
        : DEFAULT_FEATURE_FLAGS.photo_food_estimation,
    demo_food_provider:
      typeof rawFlags.demo_food_provider === "boolean"
        ? rawFlags.demo_food_provider
        : DEFAULT_FEATURE_FLAGS.demo_food_provider,
    vita_voice:
      typeof rawFlags.vita_voice === "boolean"
        ? rawFlags.vita_voice
        : DEFAULT_FEATURE_FLAGS.vita_voice,
    self_serve_plan_activation:
      typeof rawFlags.self_serve_plan_activation === "boolean"
        ? rawFlags.self_serve_plan_activation
        : DEFAULT_FEATURE_FLAGS.self_serve_plan_activation,
  };
}

export async function fetchFeatureFlags(): Promise<FeatureFlags> {
  try {
    const res = await vitalClient.getFeatureFlags();
    return resolveFeatureFlags(res.flags);
  } catch {
    // Fallback to safe local defaults when offline or unauthenticated
    return DEFAULT_FEATURE_FLAGS;
  }
}
