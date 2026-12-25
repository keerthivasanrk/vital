import {
  FLOOR_LINE,
  type PoseDiagramSpec,
  type PoseKey,
} from "@/src/components/train/poseDiagramTypes";

type UpperPoseKey =
  | "push_plank"
  | "pull_hang"
  | "squat_hinge"
  | "lunge_split"
  | "press_overhead"
  | "row_pull"
  | "core_brace";

export const UPPER_STRENGTH_POSES: Readonly<Record<UpperPoseKey & PoseKey, PoseDiagramSpec>> = {
  push_plank: {
    title: "Push & Plank Alignment",
    cueSummary: "Stacked wrists, straight trunk line, 30–45° elbow path",
    head: { cx: 146, cy: 62, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 42, y1: 108, x2: 88, y2: 88 },
      { x1: 88, y1: 88, x2: 136, y2: 72 },
      { x1: 134, y1: 74, x2: 144, y2: 98 },
      { x1: 144, y1: 98, x2: 144, y2: 120 },
    ],
    joints: [
      { x: 42, y: 108 },
      { x: 88, y: 88, focus: true },
      { x: 136, y: 72, focus: true },
      { x: 144, y: 98 },
    ],
    motionArc: "M 158 76 L 158 98",
  },
  pull_hang: {
    title: "Vertical Pull & Hang",
    cueSummary: "Depressed scapulae, tucked ribs, elbows drive downward",
    head: { cx: 100, cy: 48, r: 9 },
    segments: [
      { x1: 46, y1: 16, x2: 154, y2: 16, kind: "prop" },
      { x1: 78, y1: 18, x2: 84, y2: 42 },
      { x1: 122, y1: 18, x2: 116, y2: 42 },
      { x1: 84, y1: 42, x2: 100, y2: 58 },
      { x1: 116, y1: 42, x2: 100, y2: 58 },
      { x1: 100, y1: 58, x2: 100, y2: 92 },
      { x1: 100, y1: 92, x2: 94, y2: 124 },
      { x1: 100, y1: 92, x2: 106, y2: 124 },
    ],
    joints: [
      { x: 78, y: 18 },
      { x: 122, y: 18 },
      { x: 88, y: 54, focus: true },
      { x: 112, y: 54, focus: true },
      { x: 100, y: 92 },
    ],
    motionArc: "M 64 56 L 64 34",
  },
  squat_hinge: {
    title: "Squat & Hip Hinge",
    cueSummary: "Neutral spine, balanced midfoot pressure, knees track toes",
    head: { cx: 112, cy: 36, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 106, y1: 46, x2: 82, y2: 78 },
      { x1: 82, y1: 78, x2: 114, y2: 94 },
      { x1: 114, y1: 94, x2: 104, y2: 120 },
      { x1: 106, y1: 52, x2: 132, y2: 64 },
    ],
    joints: [
      { x: 82, y: 78, focus: true },
      { x: 114, y: 94, focus: true },
      { x: 104, y: 120 },
    ],
    motionArc: "M 64 70 L 64 94",
  },
  lunge_split: {
    title: "Split Stance & Lunge",
    cueSummary: "Hip-width track, vertical front shin, balanced torso",
    head: { cx: 100, cy: 30, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 100, y1: 40, x2: 98, y2: 76 },
      { x1: 98, y1: 76, x2: 130, y2: 90 },
      { x1: 130, y1: 90, x2: 132, y2: 120 },
      { x1: 98, y1: 76, x2: 70, y2: 102 },
      { x1: 70, y1: 102, x2: 52, y2: 120 },
    ],
    joints: [
      { x: 98, y: 76, focus: true },
      { x: 130, y: 90, focus: true },
      { x: 70, y: 102 },
    ],
    motionArc: "M 150 76 L 150 100",
  },
  press_overhead: {
    title: "Overhead Press Stack",
    cueSummary: "Ribs down, stacked wrists over elbows, tall lockout",
    head: { cx: 100, cy: 46, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 76, y1: 22, x2: 124, y2: 22, kind: "prop" },
      { x1: 82, y1: 22, x2: 86, y2: 56 },
      { x1: 118, y1: 22, x2: 114, y2: 56 },
      { x1: 86, y1: 56, x2: 114, y2: 56 },
      { x1: 100, y1: 56, x2: 100, y2: 90 },
      { x1: 100, y1: 90, x2: 88, y2: 120 },
      { x1: 100, y1: 90, x2: 112, y2: 120 },
    ],
    joints: [
      { x: 82, y: 22, focus: true },
      { x: 118, y: 22, focus: true },
      { x: 100, y: 56 },
      { x: 100, y: 90 },
    ],
    motionArc: "M 60 54 L 60 28",
  },
  row_pull: {
    title: "Hinged & Horizontal Row",
    cueSummary: "Long neutral spine, scapular retraction, controlled lower",
    head: { cx: 132, cy: 44, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 76, y1: 76, x2: 122, y2: 54 },
      { x1: 76, y1: 76, x2: 72, y2: 120 },
      { x1: 76, y1: 76, x2: 94, y2: 120 },
      { x1: 116, y1: 56, x2: 102, y2: 78 },
      { x1: 102, y1: 78, x2: 116, y2: 100 },
    ],
    joints: [
      { x: 116, y: 56, focus: true },
      { x: 102, y: 78, focus: true },
      { x: 76, y: 76 },
    ],
    motionArc: "M 140 94 L 122 72",
  },
  core_brace: {
    title: "Core Brace & Hollow",
    cueSummary: "Pelvis neutral, lower ribs stacked, steady nasal breath",
    head: { cx: 48, cy: 84, r: 9 },
    segments: [
      FLOOR_LINE,
      { x1: 58, y1: 92, x2: 102, y2: 104 },
      { x1: 102, y1: 104, x2: 150, y2: 88 },
      { x1: 68, y1: 96, x2: 42, y2: 78 },
    ],
    joints: [
      { x: 68, y: 96 },
      { x: 102, y: 104, focus: true },
      { x: 150, y: 88 },
    ],
    motionArc: "M 102 82 L 102 96",
  },
};
