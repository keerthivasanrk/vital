import { useCallback, useEffect, useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { isNetworkApiError, vitalClient } from "@/src/lib/api";
import { type CookingRichness, formatEvidenceStatus, type UtensilPreset } from "@/src/lib/copy";
import { formatNumber, type PortionCandidate, scalePortionCandidate } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { enqueueEvidence } from "@/src/lib/offlineQueue";
import { resolveActivityXpCode } from "@/src/lib/schedule";

const DEFAULT_STATUS_MESSAGE =
  "Live in-app camera capture only. Evidence stays private by default.";

function resolveMealTypeFromActivity(activityType: string): "breakfast" | "lunch" | "snack" | "dinner" {
  if (activityType.includes("breakfast")) return "breakfast";
  if (activityType.includes("dinner")) return "dinner";
  if (activityType.includes("snack")) return "snack";
  return "lunch";
}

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

  useEffect(
    () => () => {
      if (backTimerRef.current) clearTimeout(backTimerRef.current);
    },
    []
  );

  const bindCameraView = useCallback((view: CameraView | null) => {
    cameraRef.current = view;
  }, []);

  function resetForRetry(): void {
    setErrorMsg(null);
    setReviewRequired(null);
    setNoFoodGuidance(null);
    setQueuedOffline(false);
    setEvidenceId(null);
    setIsDemoEvidence(false);
    setDemoNotice(null);
    setCandidates([]);
    setWaterCaptured(false);
    setStatusMessage(DEFAULT_STATUS_MESSAGE);
  }

  function toggleTorch(): void {
    setTorchOn((prev) => !prev);
  }

  function toggleFacing(): void {
    setFacing((prev) => (prev === "back" ? "front" : "back"));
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
    });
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
    setCandidates(
      rec.candidates.map((c) => ({
        ...c,
        base_quantity_g: c.estimated_quantity_g,
        base_calories: c.calories,
        base_protein_g: c.protein_g,
        base_carbs_g: c.carbs_g,
        base_fat_g: c.fat_g,
      }))
    );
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
      await vitalClient.logMeal({
        meal_type: resolveMealTypeFromActivity(resolvedType),
        input_method: "camera",
        evidence_id: evidenceId ?? undefined,
        cooking_richness: cookingRichness,
        items: candidates.map((c) => ({
          food_id: c.food_id,
          display_name: c.canonical_name,
          quantity_g: c.estimated_quantity_g,
          confidence_low_g: c.confidence_low_g,
          confidence_high_g: c.confidence_high_g,
          detected_label: c.detected_label,
        })),
      });
      onVerifiedDone();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save meal.");
    } finally {
      setBusy(false);
    }
  }

  return {
    isMeal, permission, requestPermission, bindCameraView, facing, torchOn, busy, errorMsg,
    statusMessage, isDemoEvidence, demoNotice, reviewRequired, noFoodGuidance, queuedOffline,
    utensilPreset, setUtensilPreset, cookingRichness, setCookingRichness, waterMl, setWaterMl,
    waterCaptured, candidates, resetForRetry, toggleTorch, toggleFacing, adjustCandidateWeight,
    captureLiveEvidence, confirmWater, confirmMeal,
  };
}
