export type PoseKey =
  | "push_plank"
  | "pull_hang"
  | "squat_hinge"
  | "lunge_split"
  | "press_overhead"
  | "row_pull"
  | "core_brace"
  | "run_stride"
  | "cycle_cadence"
  | "yoga_balance"
  | "yoga_fold"
  | "mobility_rotation"
  | "sport_agility";

export interface PoseSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly kind?: "limb" | "prop";
}

export interface PoseJoint {
  readonly x: number;
  readonly y: number;
  readonly focus?: boolean;
}

export interface PoseDiagramSpec {
  readonly title: string;
  readonly cueSummary: string;
  readonly head: { readonly cx: number; readonly cy: number; readonly r: number };
  readonly segments: readonly PoseSegment[];
  readonly joints: readonly PoseJoint[];
  readonly motionArc?: string;
}

export const FLOOR_LINE: PoseSegment = { x1: 18, y1: 122, x2: 182, y2: 122, kind: "prop" };
