import React, { useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  AlertTriangle,
  Camera,
  CloudOff,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Zap,
  ZapOff,
} from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { CookingRichness, enqueueEvidence, UtensilPreset } from "@/src/lib/offlineQueue";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const XP_MAP: Record<string, string> = {
  gym: "complete_workout",
  home_workout: "complete_workout",
  calisthenics: "complete_workout",
  yoga: "complete_workout",
  workout: "complete_workout",
  running: "movement_goal",
  movement: "movement_goal",
  drinking_water: "hydration_target",
  hydration: "hydration_target",
  eating_breakfast: "meal_logging",
  eating_lunch: "meal_logging",
  eating_dinner: "meal_logging",
  meal: "meal_logging",
};

const UTENSIL_PRESETS: Array<{ id: UtensilPreset; label: string }> = [
  { id: "small_katori", label: "Small Katori" },
  { id: "medium_bowl", label: "Medium Bowl" },
  { id: "large_bowl", label: "Large Bowl" },
];

const RICHNESS_OPTIONS: Array<{ id: CookingRichness; label: string }> = [
  { id: "home_light", label: "Home Light" },
  { id: "standard", label: "Standard" },
  { id: "restaurant_rich", label: "Restaurant Rich" },
];

interface MealCandidateItem {
  food_id: string;
  canonical_name: string;
  estimated_quantity_g: number;
  confidence_low_g: number;
  confidence_high_g: number;
  calories: number;
  protein_g: number;
  base_quantity_g: number;
  base_calories: number;
  base_protein_g: number;
  detected_label: string;
}

function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    msg.includes("network request failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("network error") ||
    msg.includes("timed out") ||
    msg.includes("connection")
  );
}

export default function CameraVerifyScreen() {
  const { activityType } = useLocalSearchParams<{ activityType?: string }>();
  const resolvedType = activityType || "gym";
  const isMeal = resolvedType.includes("meal") || resolvedType.startsWith("eating_");
  const isWater = resolvedType.includes("water") || resolvedType === "hydration";

  const router = useRouter();
  const { palette } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [facing, setFacing] = useState<"back" | "front">(isWater ? "front" : "back");
  const [torchOn, setTorchOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    "Live in-app camera capture only. Evidence stays private by default."
  );
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [reviewRequired, setReviewRequired] = useState<{ reason: string; confidence: number } | null>(null);
  const [queuedOffline, setQueuedOffline] = useState(false);

  const [utensilPreset, setUtensilPreset] = useState<UtensilPreset>("medium_bowl");
  const [cookingRichness, setCookingRichness] = useState<CookingRichness>("standard");

  const [waterMl, setWaterMl] = useState(300);
  const [waterCaptured, setWaterCaptured] = useState(false);
  const [candidates, setCandidates] = useState<MealCandidateItem[]>([]);

  if (!permission) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>Checking camera permission...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    const permanentlyDenied = permission.canAskAgain === false;
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <Camera size={36} color={palette.accentLime} />
        <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
          Camera Access Required
        </Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
          {permanentlyDenied
            ? "Camera permission was denied in system settings. Enable camera access in Settings to verify live activities."
            : "VITAL activates the camera only when you verify an activity—never in the background."}
        </Text>
        {permanentlyDenied ? (
          <VitalButton label="Open Device Settings" onPress={() => Linking.openSettings()} />
        ) : (
          <VitalButton label="Allow Camera Access" onPress={requestPermission} />
        )}
      </View>
    );
  }

  function resetForRetry() {
    setReviewRequired(null);
    setQueuedOffline(false);
    setEvidenceId(null);
    setCandidates([]);
    setWaterCaptured(false);
    setStatusMessage("Live in-app camera capture only. Evidence stays private by default.");
  }

  async function captureLiveEvidence() {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    setReviewRequired(null);
    setQueuedOffline(false);
    setStatusMessage("Capturing live photo...");

    let photoBase64: string | null = null;
    try {
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.45 });
      if (!photo?.base64) {
        setStatusMessage("Capture failed — please retry.");
        setBusy(false);
        return;
      }
      photoBase64 = photo.base64;

      setStatusMessage("Issuing capture nonce & analyzing live photo...");
      const sess = await vitalClient.startCaptureSession(resolvedType);
      const res = await vitalClient.submitLiveEvidence({
        session_id: sess.session_id,
        nonce: sess.nonce,
        image_base64: photoBase64,
      });
      setEvidenceId(res.evidence_id);

      if (res.status === "review_required") {
        triggerHaptic("medium");
        setReviewRequired({
          reason: res.reason || "Low lighting or unclear framing detected.",
          confidence: res.ai_confidence,
        });
        setStatusMessage(
          `Review required (${Math.round(res.ai_confidence * 100)}%). Retake with brighter lighting or clearer framing.`
        );
        return;
      }

      triggerHaptic("success");
      const xpCode = XP_MAP[resolvedType];
      if (res.status === "evidence_accepted" && xpCode) {
        await vitalClient.awardActivity(xpCode, `evidence:${res.evidence_id}`, res.evidence_id);
      }

      if (isMeal) {
        const rec = await vitalClient.recognizeFood({
          evidence_id: res.evidence_id,
          detected_hints: ["Cooked White Rice", "Dal Tadka", "Curd (Dahi)"],
          bowl_mode: "basic",
          utensil_preset: utensilPreset,
          cooking_richness: cookingRichness,
        });
        setCandidates(
          rec.candidates.map((c) => ({
            food_id: c.food_id,
            canonical_name: c.canonical_name,
            estimated_quantity_g: c.estimated_quantity_g,
            confidence_low_g: c.confidence_low_g,
            confidence_high_g: c.confidence_high_g,
            calories: c.calories,
            protein_g: c.protein_g,
            base_quantity_g: c.estimated_quantity_g,
            base_calories: c.calories,
            base_protein_g: c.protein_g,
            detected_label: c.detected_label,
          }))
        );
        setStatusMessage(
          `Photo Captured (${Math.round(res.ai_confidence * 100)}% confidence). Quantities are estimates—adjust below.`
        );
      } else if (isWater) {
        setWaterCaptured(true);
        setStatusMessage(
          `Photo Captured (${res.status}). Confirm container volume below (photo shows container, not swallowing).`
        );
      } else {
        setStatusMessage(
          `AI Context Recognised (${Math.round(res.ai_confidence * 100)}%).`
        );
        setTimeout(() => router.back(), 1000);
      }
    } catch (err) {
      if (photoBase64 && isNetworkError(err)) {
        try {
          await enqueueEvidence({
            activityType: resolvedType,
            imageBase64: photoBase64,
            bowlMode: "basic",
            utensilPreset,
            cookingRichness,
          });
          setQueuedOffline(true);
          setStatusMessage(
            "Pending Sync (Queued Offline) — Your live capture is saved securely and can be retried from Today when back online."
          );
          return;
        } catch {
          // fall through to generic error message if SecureStore also fails
        }
      }
      setStatusMessage(err instanceof Error ? err.message : "Verification failed—you can retry.");
    } finally {
      setBusy(false);
    }
  }

  function adjustCandidateWeight(idx: number, delta: number) {
    setCandidates((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const nextG = Math.max(20, item.estimated_quantity_g + delta);
        const ratio = item.base_quantity_g > 0 ? nextG / item.base_quantity_g : 1;
        return {
          ...item,
          estimated_quantity_g: nextG,
          calories: Math.round(item.base_calories * ratio * 10) / 10,
          protein_g: Math.round(item.base_protein_g * ratio * 10) / 10,
        };
      })
    );
  }

  async function confirmWater() {
    setBusy(true);
    try {
      await vitalClient.logHydration(waterMl, evidenceId ?? undefined);
      router.back();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not save hydration log.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmMeal() {
    if (candidates.length === 0) return;
    setBusy(true);
    try {
      const mealType = resolvedType.includes("breakfast")
        ? "breakfast"
        : resolvedType.includes("dinner")
        ? "dinner"
        : "lunch";
      await vitalClient.logMeal({
        meal_type: mealType,
        input_method: "camera",
        evidence_id: evidenceId ?? undefined,
        cooking_richness: cookingRichness,
        items: candidates.map((c) => ({
          food_id: c.food_id,
          display_name: c.canonical_name,
          quantity_g: c.estimated_quantity_g,
          detected_label: c.detected_label,
        })),
      });
      router.back();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not save meal.");
    } finally {
      setBusy(false);
    }
  }

  const totalMealCalories = candidates.reduce((sum, c) => sum + c.calories, 0);
  const totalMealProtein = candidates.reduce((sum, c) => sum + c.protein_g, 0);

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      {queuedOffline ? (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <CloudOff size={40} color={palette.warning} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            Pending Sync (Queued Offline)
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
            Your live camera capture was saved securely on-device. Retry syncing from the Today screen once you have a connection.
          </Text>
          <VitalButton label="Back to Today" onPress={() => router.back()} />
          <VitalButton label="Capture Another" variant="secondary" onPress={resetForRetry} />
        </View>
      ) : reviewRequired ? (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <AlertTriangle size={40} color={palette.warning} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            Clearer Capture Needed ({Math.round(reviewRequired.confidence * 100)}%)
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
            {reviewRequired.reason} Try enabling Torch in low light or framing the activity clearly.
          </Text>
          <VitalButton label="Retry Capture" onPress={resetForRetry} />
          <VitalButton label="Cancel" variant="ghost" onPress={() => router.back()} />
        </View>
      ) : candidates.length === 0 && !waterCaptured ? (
        <View style={styles.cameraWrap}>
          <CameraView ref={cameraRef} style={styles.camera} facing={facing} enableTorch={torchOn} />
          <View style={styles.cameraControls}>
            <Pressable
              onPress={() => setTorchOn((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={torchOn ? "Turn torch off" : "Turn torch on"}
              style={[
                styles.camCtrlBtn,
                { backgroundColor: torchOn ? palette.accentLime : "rgba(10,16,23,0.72)" },
              ]}
            >
              {torchOn ? (
                <Zap size={18} color={palette.accentLimeInk} />
              ) : (
                <ZapOff size={18} color="#F5F7FA" />
              )}
            </Pressable>
            <Pressable
              onPress={() => setFacing(facing === "back" ? "front" : "back")}
              accessibilityRole="button"
              accessibilityLabel="Flip camera"
              style={[styles.camCtrlBtn, { backgroundColor: "rgba(10,16,23,0.72)" }]}
            >
              <RefreshCw size={18} color="#F5F7FA" />
            </Pressable>
          </View>
          <View style={styles.lowLightPill}>
            <Text style={[TYPE.caption, { color: "#F5F7FA" }]}>
              Low light? Toggle Torch for sharper detection.
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: SPACING.xl, gap: 12 }}>
          {waterCaptured ? (
            <VitalSurface style={{ gap: 12 }}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Confirm Water Quantity</Text>
              <Text style={[TYPE.h1, { color: palette.accentCyan }]}>{waterMl} ml</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[200, 300, 500, 750].map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => setWaterMl(v)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${v} ml`}
                    style={[
                      styles.stepBtn,
                      {
                        paddingHorizontal: 14,
                        width: "auto",
                        backgroundColor: waterMl === v ? palette.accentCyanSoft : palette.surfaceElevated,
                      },
                    ]}
                  >
                    <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{v} ml</Text>
                  </Pressable>
                ))}
              </View>
            </VitalSurface>
          ) : (
            <>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Confirm &amp; Edit Detected Foods</Text>
              <Text style={[TYPE.secondary, { color: palette.accentLimeText, fontWeight: "700" }]}>
                Total: {Math.round(totalMealCalories)} kcal · {Math.round(totalMealProtein * 10) / 10} g protein (
                {cookingRichness.replace("_", " ")})
              </Text>
              {candidates.map((c, idx) => (
                <VitalSurface key={`${c.food_id}-${idx}`} style={styles.mealRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {c.canonical_name}
                    </Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                      Est. {c.estimated_quantity_g} g (range {c.confidence_low_g}–{c.confidence_high_g} g) · ~
                      {Math.round(c.calories)} kcal · {Math.round(c.protein_g * 10) / 10} g P
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Pressable
                      onPress={() => adjustCandidateWeight(idx, -25)}
                      accessibilityRole="button"
                      accessibilityLabel={`Decrease ${c.canonical_name} portion by 25 grams`}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Minus size={14} color={palette.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => adjustCandidateWeight(idx, 25)}
                      accessibilityRole="button"
                      accessibilityLabel={`Increase ${c.canonical_name} portion by 25 grams`}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Plus size={14} color={palette.textPrimary} />
                    </Pressable>
                  </View>
                </VitalSurface>
              ))}
            </>
          )}
        </ScrollView>
      )}

      {!queuedOffline && !reviewRequired ? (
        <View style={[styles.footer, { backgroundColor: palette.surface, borderTopColor: palette.borderSubtle }]}>
          {isMeal && candidates.length === 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>BOWL / UTENSIL PRESET</Text>
              <View style={styles.chipRow}>
                {UTENSIL_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => setUtensilPreset(preset.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Utensil preset ${preset.label}`}
                    style={[
                      styles.presetPill,
                      {
                        backgroundColor:
                          utensilPreset === preset.id ? palette.accentCyanSoft : palette.surfaceElevated,
                        borderColor: utensilPreset === preset.id ? palette.accentCyan : palette.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{preset.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>COOKING RICHNESS</Text>
              <View style={styles.chipRow}>
                {RICHNESS_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => setCookingRichness(opt.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Cooking richness ${opt.label}`}
                    style={[
                      styles.presetPill,
                      {
                        backgroundColor:
                          cookingRichness === opt.id ? palette.accentAISoft : palette.surfaceElevated,
                        borderColor: cookingRichness === opt.id ? palette.accentAI : palette.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{opt.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={16} color={palette.accentLime} />
            <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>{statusMessage}</Text>
          </View>
          {waterCaptured ? (
            <VitalButton label={`Save ${waterMl} ml Water`} loading={busy} onPress={confirmWater} />
          ) : candidates.length > 0 ? (
            <VitalButton label="Confirm & Save Meal" loading={busy} onPress={confirmMeal} />
          ) : (
            <VitalButton
              label="Capture Live Photo"
              loading={busy}
              icon={<Camera size={18} color={palette.accentLimeInk} />}
              onPress={captureLiveEvidence}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  cameraWrap: { flex: 1 },
  camera: { flex: 1 },
  cameraControls: {
    position: "absolute",
    top: 16,
    right: 16,
    flexDirection: "row",
    gap: 10,
  },
  camCtrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  lowLightPill: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    backgroundColor: "rgba(10,16,23,0.72)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  footer: {
    padding: SPACING.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: SPACING.md,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  mealRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  presetPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
