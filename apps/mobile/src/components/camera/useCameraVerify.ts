import { useCallback, useEffect, useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  buildMealLogPayloadFromCamera,
  buildPendingDraftFromCandidates,
  mapRecognitionCandidates,
} from "@/src/components/camera/cameraVerifyHelpers";
import { setPendingFuelDraft } from "@/src/components/fuel/fuelDraftBridge";
import { isNetworkApiError, vitalClient } from "@/src/lib/api";
import { type CookingRichness, formatEvidenceStatus, type UtensilPreset } from "@/src/lib/copy";
import { formatNumber, type PortionCandidate, scalePortionCandidate } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { i18n } from "@/src/lib/i18n";
import { enqueueEvidence } from "@/src/lib/offlineQueue";
import { resolveActivityXpCode } from "@/src/lib/schedule";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

const DEFAULT_STATUS_MESSAGE =
  "Live in-app camera capture only. Evidence stays private by default.";

export function useCameraVerify(activityType: string | undefined, onVerifiedDone: () => void) {
  const resolvedType = activityType || "gym";
  const isMeal = resolvedType.includes("meal") || resolvedType.startsWith("eating_");
  const isWater = resolvedType.includes("water") || resolvedType === "hydration";

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const backTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [facing, setFacing] = useState<"back" | "front">(isWater ? "front" : "back");
  const [torchOn, setTorchOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(DEFAULT_STATUS_MESSAGE);
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [saveEvidence, setSaveEvidence] = useState(false);
  const [modeBadge, setModeBadge] = useState<string>(i18n.t("fuel.photoAssistBadge"));
  const [photoRetained, setPhotoRetained] = useState(false);
  const [transientDisposed, setTransientDisposed] = useState(false);
  const [isDemoEvidence, setIsDemoEvidence] = useState(false);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const [reviewRequired, setReviewRequired] = useState<{ reason: string; confidence: number } | null>(
    null
  );
  const [noFoodGuidance, setNoFoodGuidance] = useState<string | null>(null);
  const [queuedOffline, setQueuedOffline] = useState(false);
  const [utensilPreset, setUtensilPreset] = useState<UtensilPreset>("medium_bowl");
  const [cookingRichness, setCookingRichness] = useState<CookingRichness>("standard");
  const [waterMl, setWaterMl] = useState(300);
  const [waterCaptured, setWaterCaptured] = useState(false);
  const [candidates, setCandidates] = useState<PortionCandidate[]>([]);

  useEffect(() => () => {
    if (backTimerRef.current) clearTimeout(backTimerRef.current);
  }, []);

  const bindCameraView = useCallback((view: CameraView | null) => {
    cameraRef.current = view;
  }, []);

  function resetForRetry(): void {
    setErrorMsg(null);
    setReviewRequired(null);
    setNoFoodGuidance(null);
    setQueuedOffline(false);
    setEvidenceId(null);
    setPhotoRetained(false);
    setTransientDisposed(false);
    setModeBadge(i18n.t("fuel.photoAssistBadge"));
    setIsDemoEvidence(false);
    setDemoNotice(null);
    setCandidates([]);
    setWaterCaptured(false);
    setStatusMessage(DEFAULT_STATUS_MESSAGE);
  }

  function adjustCandidateWeight(idx: number, delta: number): void {
    setCandidates((prev) =>
      prev.map((item, i) => (i === idx ? scalePortionCandidate(item, delta) : item))
    );
  }

  async function processMealRecognition(evId: string, confidence: number, evIsDemo?: boolean): Promise<void> {
    const rec = await vitalClient.recognizeFood({
      evidence_id: evId,
      bowl_mode: "basic",
      utensil_preset: utensilPreset,
      cooking_richness: cookingRichness,
      save_evidence: saveEvidence,
    });
    setModeBadge(rec.mode_badge || i18n.t("fuel.photoAssistBadge"));
    setPhotoRetained(Boolean(rec.photo_retained ?? saveEvidence));
    setTransientDisposed(Boolean(rec.transient_disposed ?? !saveEvidence));
    setEvidenceId(rec.evidence_id ?? null);
    setIsDemoEvidence(Boolean(evIsDemo || rec.is_demo || rec.candidates.some((c) => c.is_demo)));
    setDemoNotice(rec.demo_notice ?? null);

    if (rec.status === "no_food_detected" || rec.candidates.length === 0) {
      setCandidates([]);
      setNoFoodGuidance(
        rec.guidance ||
          "No food items were clearly detected. Retake in bright lighting or search foods manually."
      );
      setStatusMessage("No meal items detected automatically.");
      return;
    }
    setCandidates(mapRecognitionCandidates(rec.candidates));
    setStatusMessage(
      `${formatEvidenceStatus("evidence_accepted")} (${formatNumber(Math.round(confidence * 100))}%). Quantities are estimates — adjust below.`
    );
  }

  async function captureLiveEvidence(): Promise<void> {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    setErrorMsg(null);
    setReviewRequired(null);
    setNoFoodGuidance(null);
    setQueuedOffline(false);
    setStatusMessage("Capturing live photo...");

    let photoBase64: string | null = null;
    try {
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.45 });
      if (!photo?.base64) {
        setErrorMsg("Capture failed. Please try taking the photo again.");
        return;
      }
      photoBase64 = photo.base64;
      setStatusMessage("Issuing capture nonce and checking image quality...");
      const sess = await vitalClient.startCaptureSession(resolvedType);
      const res = await vitalClient.submitLiveEvidence({
        session_id: sess.session_id,
        nonce: sess.nonce,
        image_base64: photoBase64,
      });
      setEvidenceId(res.evidence_id);
      setIsDemoEvidence(Boolean(res.is_demo));

      if (res.status === "review_required" || res.status === "rejected") {
        triggerHaptic("medium");
        setReviewRequired({
          reason: res.reason || "Low lighting or unclear framing detected.",
          confidence: res.ai_confidence,
        });
        setStatusMessage(
          `${formatEvidenceStatus(res.status)} (${formatNumber(Math.round(res.ai_confidence * 100))}%).`
        );
        return;
      }

      triggerHaptic("success");
      const xpCode = resolveActivityXpCode(resolvedType);
      if (res.status === "evidence_accepted" && xpCode) {
        await vitalClient.awardActivity(xpCode, `evidence:${res.evidence_id}`, res.evidence_id);
      }

      if (isMeal) {
        await processMealRecognition(res.evidence_id, res.ai_confidence, res.is_demo);
      } else if (isWater) {
        setWaterCaptured(true);
        setStatusMessage(`${formatEvidenceStatus(res.status)}. Confirm container volume below.`);
      } else {
        setStatusMessage(
          `${formatEvidenceStatus(res.status)} (${formatNumber(Math.round(res.ai_confidence * 100))}%).`
        );
        backTimerRef.current = setTimeout(onVerifiedDone, 900);
      }
    } catch (err) {
      if (photoBase64 && isNetworkApiError(err)) {
        try {
          await enqueueEvidence({
            activityType: resolvedType,
            imageBase64: photoBase64,
            bowlMode: "basic",
            utensilPreset,
            cookingRichness,
          });
          setQueuedOffline(true);
          setStatusMessage("Pending Sync (Queued Offline).");
          return;
        } catch {
          // Fall through if offline queue write fails
        }
      }
      setErrorMsg(err instanceof Error ? err.message : "Verification failed — please retry.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmWater(): Promise<void> {
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.logHydration(waterMl, evidenceId ?? undefined);
      trackTelemetryEvent("water_logged", { surface: "camera_verify", source: "proof_sip" });
      onVerifiedDone();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save hydration log.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmMeal(): Promise<void> {
    if (candidates.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.logMeal(
        buildMealLogPayloadFromCamera({
          resolvedType, cookingRichness, evidenceId, photoRetained, candidates,
        })
      );
      trackTelemetryEvent("meal_saved", { surface: "camera_verify", input_method: "camera" });
      onVerifiedDone();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save meal.");
    } finally {
      setBusy(false);
    }
  }

  function openInMealBuilder(onNavigate: () => void): void {
    setPendingFuelDraft(
      buildPendingDraftFromCandidates({
        resolvedType, cookingRichness, evidenceId: photoRetained ? evidenceId : null, candidates,
      })
    );
    onNavigate();
  }

  return {
    isMeal, permission, requestPermission, bindCameraView, facing, torchOn, busy, errorMsg,
    statusMessage, saveEvidence, setSaveEvidence, modeBadge, photoRetained, transientDisposed,
    isDemoEvidence, demoNotice, reviewRequired, noFoodGuidance, queuedOffline, utensilPreset,
    setUtensilPreset, cookingRichness, setCookingRichness, waterMl, setWaterMl, waterCaptured,
    candidates, resetForRetry, toggleTorch: () => setTorchOn((p) => !p),
    toggleFacing: () => setFacing((p) => (p === "back" ? "front" : "back")),
    adjustCandidateWeight, captureLiveEvidence, confirmWater, confirmMeal, openInMealBuilder,
  };
}
