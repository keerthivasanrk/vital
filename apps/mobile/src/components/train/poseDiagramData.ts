import { CARDIO_MOBILITY_POSES } from "@/src/components/train/poseDiagramLowerCardioData";
import type { PoseDiagramSpec, PoseKey } from "@/src/components/train/poseDiagramTypes";
import { UPPER_STRENGTH_POSES } from "@/src/components/train/poseDiagramUpperData";

export type { PoseDiagramSpec, PoseJoint, PoseKey, PoseSegment } from "@/src/components/train/poseDiagramTypes";

export const POSE_DIAGRAMS: Readonly<Record<PoseKey, PoseDiagramSpec>> = {
  ...UPPER_STRENGTH_POSES,
  ...CARDIO_MOBILITY_POSES,
};

export function resolvePoseSpec(poseKey: string | null | undefined): {
  readonly resolvedKey: PoseKey;
  readonly spec: PoseDiagramSpec;
} {
  if (poseKey && poseKey in POSE_DIAGRAMS) {
    const key = poseKey as PoseKey;
    return { resolvedKey: key, spec: POSE_DIAGRAMS[key] };
  }
  return { resolvedKey: "core_brace", spec: POSE_DIAGRAMS.core_brace };
}
