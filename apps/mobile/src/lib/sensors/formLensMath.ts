export interface PosePoint2D {
  readonly x: number;
  readonly y: number;
  readonly score?: number;
}

export interface PoseKeypoints {
  readonly hip?: PosePoint2D;
  readonly knee?: PosePoint2D;
  readonly ankle?: PosePoint2D;
  readonly shoulder?: PosePoint2D;
  readonly elbow?: PosePoint2D;
  readonly wrist?: PosePoint2D;
}

export type FormLensExercise = "squat" | "pushup" | "plank";
export type RepPhase = "top" | "descending" | "bottom" | "ascending" | "holding" | "neutral";

export interface FormLensState {
  readonly exercise: FormLensExercise;
  readonly repCount: number;
  readonly phase: RepPhase;
  readonly lastAngleDeg: number;
  readonly holdSeconds: number;
  readonly cue: string;
}

const RAD_TO_DEG = 180 / Math.PI;
const MIN_CONFIDENCE = 0.2;

function isUsablePoint(pt?: PosePoint2D): pt is PosePoint2D {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
  return pt.score === undefined || pt.score >= MIN_CONFIDENCE;
}

export function computeJointAngleDeg(a: PosePoint2D, b: PosePoint2D, c: PosePoint2D): number {
  if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) return 0;
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return 0;
  if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return 0;

  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;

  const magBa = Math.hypot(bax, bay);
  const magBc = Math.hypot(bcx, bcy);
  if (magBa <= 1e-6 || magBc <= 1e-6) return 0;

  const cosine = (bax * bcx + bay * bcy) / (magBa * magBc);
  const clamped = Math.min(1, Math.max(-1, cosine));
  return Math.round(Math.acos(clamped) * RAD_TO_DEG * 10) / 10;
}

export function createFormLensState(exercise: FormLensExercise): FormLensState {
  return {
    exercise,
    repCount: 0,
    phase: exercise === "plank" ? "neutral" : "top",
    lastAngleDeg: 180,
    holdSeconds: 0,
    cue:
      exercise === "plank"
        ? "Align shoulders, hips, and ankles in a straight line."
        : "Set stance and start with controlled depth.",
  };
}

function advanceRepCycle(
  state: FormLensState,
  angleDeg: number,
  topDeg: number,
  bottomDeg: number,
  bottomCue: string,
  topCue: string
): FormLensState {
  if (angleDeg <= bottomDeg) {
    return { ...state, phase: "bottom", lastAngleDeg: angleDeg, cue: bottomCue };
  }
  if (state.phase === "bottom" && angleDeg > bottomDeg && angleDeg < topDeg) {
    return { ...state, phase: "ascending", lastAngleDeg: angleDeg, cue: "Drive up smoothly." };
  }
  if ((state.phase === "bottom" || state.phase === "ascending") && angleDeg >= topDeg) {
    return {
      ...state,
      repCount: state.repCount + 1,
      phase: "top",
      lastAngleDeg: angleDeg,
      cue: topCue,
    };
  }
  if (state.phase === "top" && angleDeg < topDeg - 10) {
    return { ...state, phase: "descending", lastAngleDeg: angleDeg, cue: "Control the descent." };
  }
  if (angleDeg >= topDeg) {
    return { ...state, phase: "top", lastAngleDeg: angleDeg, cue: topCue };
  }
  return { ...state, lastAngleDeg: angleDeg };
}

export function stepFormLensState(
  state: FormLensState,
  keypoints: PoseKeypoints,
  deltaSeconds = 0.5
): FormLensState {
  if (state.exercise === "squat") {
    if (!isUsablePoint(keypoints.hip) || !isUsablePoint(keypoints.knee) || !isUsablePoint(keypoints.ankle)) {
      return { ...state, cue: "Keep hip, knee, and ankle visible in frame." };
    }
    const kneeDeg = computeJointAngleDeg(keypoints.hip, keypoints.knee, keypoints.ankle);
    return advanceRepCycle(
      state,
      kneeDeg,
      155,
      100,
      "Good squat depth — drive evenly through mid-foot.",
      "Full lockout — steady next rep."
    );
  }

  if (state.exercise === "pushup") {
    if (!isUsablePoint(keypoints.shoulder) || !isUsablePoint(keypoints.elbow) || !isUsablePoint(keypoints.wrist)) {
      return { ...state, cue: "Keep shoulder, elbow, and wrist visible in frame." };
    }
    const elbowDeg = computeJointAngleDeg(keypoints.shoulder, keypoints.elbow, keypoints.wrist);
    return advanceRepCycle(
      state,
      elbowDeg,
      155,
      95,
      "Solid bottom position — press cleanly to lockout.",
      "Arms extended — brace core for next rep."
    );
  }

  if (!isUsablePoint(keypoints.shoulder) || !isUsablePoint(keypoints.hip) || !isUsablePoint(keypoints.ankle)) {
    return { ...state, phase: "neutral", cue: "Keep shoulder, hip, and ankle aligned in frame." };
  }
  const alignDeg = computeJointAngleDeg(keypoints.shoulder, keypoints.hip, keypoints.ankle);
  const safeDelta = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
  if (alignDeg >= 160 && alignDeg <= 180) {
    return {
      ...state,
      phase: "holding",
      lastAngleDeg: alignDeg,
      holdSeconds: Math.round((state.holdSeconds + safeDelta) * 10) / 10,
      cue: "Aligned plank line — steady breathing.",
    };
  }
  return {
    ...state,
    phase: "neutral",
    lastAngleDeg: alignDeg,
    cue: "Keep hips level with shoulders and ankles.",
  };
}
