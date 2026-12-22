export const MOTION_DURATION = {
  fast: 120,
  normal: 200,
  slow: 320,
} as const;

export const MOTION_SPRINGS = {
  snappy: { damping: 18, stiffness: 260, mass: 0.9 },
  gentle: { damping: 20, stiffness: 160, mass: 1 },
  bouncy: { damping: 12, stiffness: 220, mass: 0.85 },
} as const;

export type MotionDurationKey = keyof typeof MOTION_DURATION;
export type MotionSpringKey = keyof typeof MOTION_SPRINGS;

export const STAGGER_STEP_MS = 36;

export function getStaggerDelay(index: number, reducedMotion = false): number {
  if (reducedMotion || !Number.isFinite(index) || index <= 0) {
    return 0;
  }
  return Math.floor(index) * STAGGER_STEP_MS;
}

export function getMotionDuration(key: MotionDurationKey, reducedMotion = false): number {
  if (reducedMotion) {
    return 0;
  }
  return MOTION_DURATION[key];
}
