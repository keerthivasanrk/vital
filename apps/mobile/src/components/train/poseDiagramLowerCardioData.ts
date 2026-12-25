import {
  FLOOR_LINE,
  type PoseDiagramSpec,
  type PoseKey,
} from "@/src/components/train/poseDiagramTypes";

type CardioMobilityPoseKey =
  | "run_stride"
  | "cycle_cadence"
  | "yoga_balance"
  | "yoga_fold"
  | "mobility_rotation"
  | "sport_agility";

export const CARDIO_MOBILITY_POSES: Readonly<
  Record<CardioMobilityPoseKey & PoseKey, PoseDiagramSpec>
> = {
  run_stride: {
    title: "Cadence Run Stride",
    cueSummary: "Tall forward ankle lean, compact arm swing, midfoot strike",
    head: { cx: 114, cy: 30, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 108, y1: 40, x2: 94, y2: 76 },
      { x1: 94, y1: 76, x2: 124, y2: 92 },
      { x1: 124, y1: 92, x2: 122, y2: 120 },
      { x1: 94, y1: 76, x2: 68, y2: 98 },
      { x1: 68, y1: 98, x2: 52, y2: 114 },
      { x1: 104, y1: 48, x2: 126, y2: 60 },
      { x1: 104, y1: 48, x2: 82, y2: 60 },
    ],
    joints: [
      { x: 94, y: 76, focus: true },
      { x: 124, y: 92, focus: true },
      { x: 68, y: 98 },
    ],
    motionArc: "M 140 50 L 166 50",
  },
  cycle_cadence: {
    title: "Cycling Posture & Stroke",
    cueSummary: "25–35° bottom knee bend, soft elbows, smooth circular spin",
    head: { cx: 124, cy: 36, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 62, y1: 104, x2: 96, y2: 104, kind: "prop" },
      { x1: 96, y1: 104, x2: 136, y2: 104, kind: "prop" },
      { x1: 118, y1: 46, x2: 88, y2: 72 },
      { x1: 116, y1: 48, x2: 136, y2: 64 },
      { x1: 88, y1: 72, x2: 106, y2: 90 },
      { x1: 106, y1: 90, x2: 98, y2: 112 },
    ],
    joints: [
      { x: 88, y: 72 },
      { x: 106, y: 90, focus: true },
      { x: 98, y: 112, focus: true },
    ],
    motionArc: "M 114 102 A 14 14 0 1 1 88 102",
  },
  yoga_balance: {
    title: "Single-Leg Balance Flow",
    cueSummary: "Three-point foot root, soft standing knee, calm focal gaze",
    head: { cx: 100, cy: 26, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 100, y1: 36, x2: 100, y2: 72 },
      { x1: 100, y1: 72, x2: 100, y2: 120 },
      { x1: 100, y1: 72, x2: 124, y2: 86 },
      { x1: 124, y1: 86, x2: 104, y2: 96 },
      { x1: 100, y1: 46, x2: 78, y2: 28 },
      { x1: 100, y1: 46, x2: 122, y2: 28 },
    ],
    joints: [
      { x: 100, y: 72, focus: true },
      { x: 100, y: 120, focus: true },
      { x: 124, y: 86 },
    ],
  },
  yoga_fold: {
    title: "Hip-Crease Fold & Flow",
    cueSummary: "Lengthen spine before folding, soften knees as needed",
    head: { cx: 128, cy: 84, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 84, y1: 58, x2: 120, y2: 78 },
      { x1: 84, y1: 58, x2: 82, y2: 120 },
      { x1: 118, y1: 78, x2: 116, y2: 116 },
    ],
    joints: [
      { x: 84, y: 58, focus: true },
      { x: 82, y: 92 },
      { x: 116, y: 116 },
    ],
    motionArc: "M 142 62 Q 146 84 134 102",
  },
  mobility_rotation: {
    title: "Controlled Joint Rotation",
    cueSummary: "Isolate target segment inside comfortable active range",
    head: { cx: 100, cy: 30, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 100, y1: 40, x2: 100, y2: 78 },
      { x1: 100, y1: 78, x2: 86, y2: 120 },
      { x1: 100, y1: 78, x2: 114, y2: 120 },
      { x1: 70, y1: 50, x2: 130, y2: 46 },
    ],
    joints: [
      { x: 100, y: 48, focus: true },
      { x: 70, y: 50 },
      { x: 130, y: 46 },
      { x: 100, y: 78 },
    ],
    motionArc: "M 74 36 Q 100 22 126 36",
  },
  sport_agility: {
    title: "Athletic Ready & Cut",
    cueSummary: "Quarter-squat stance, level head, soft hip-knee deceleration",
    head: { cx: 100, cy: 34, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 100, y1: 44, x2: 96, y2: 76 },
      { x1: 96, y1: 76, x2: 74, y2: 96 },
      { x1: 74, y1: 96, x2: 68, y2: 120 },
      { x1: 96, y1: 76, x2: 122, y2: 94 },
      { x1: 122, y1: 94, x2: 132, y2: 120 },
      { x1: 98, y1: 52, x2: 74, y2: 66 },
      { x1: 98, y1: 52, x2: 126, y2: 62 },
    ],
    joints: [
      { x: 96, y: 76, focus: true },
      { x: 74, y: 96 },
      { x: 122, y: 94, focus: true },
    ],
    motionArc: "M 142 96 L 168 96",
  },
};
