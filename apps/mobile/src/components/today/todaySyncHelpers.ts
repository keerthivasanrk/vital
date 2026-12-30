import { vitalClient } from "@/src/lib/api";
import { type QueuedEvidenceItem, removeQueuedEvidence } from "@/src/lib/offlineQueue";
import { resolveActivityXpCode } from "@/src/lib/schedule";

export function fetchSafely<T>(call?: () => Promise<T> | undefined): Promise<T | null> {
  try {
    const maybe = call?.();
    return maybe && typeof maybe.catch === "function" ? maybe.catch(() => null) : Promise.resolve(null);
  } catch {
    return Promise.resolve(null);
  }
}

export async function processQueuedEvidenceItems(
  items: readonly QueuedEvidenceItem[]
): Promise<void> {
  for (const item of items) {
    const sess = await vitalClient.startCaptureSession(item.activityType);
    const res = await vitalClient.submitLiveEvidence({
      session_id: sess.session_id,
      nonce: sess.nonce,
      image_base64: item.imageBase64,
    });
    const xpCode = resolveActivityXpCode(item.activityType);
    if (res.status === "evidence_accepted" && xpCode) {
      await vitalClient.awardActivity(xpCode, `evidence:${res.evidence_id}`, res.evidence_id);
    }
    await removeQueuedEvidence(item.id);
  }
}
