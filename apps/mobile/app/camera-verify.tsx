import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Camera, ShieldCheck } from "lucide-react-native";
import { CameraLivePreview } from "@/src/components/camera/CameraLivePreview";
import { CaptureStateView } from "@/src/components/camera/CaptureStateView";
import { MealConfirmList } from "@/src/components/camera/MealConfirmList";
import { MealPresetControls } from "@/src/components/camera/MealPresetControls";
import { useCameraVerify } from "@/src/components/camera/useCameraVerify";
import { WaterConfirmCard } from "@/src/components/camera/WaterConfirmCard";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import { formatHydrationMl } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function CameraVerifyScreen() {
  const { activityType } = useLocalSearchParams<{ activityType?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { palette } = useTheme();
  const cam = useCameraVerify(activityType, () => router.back());

  if (!cam.permission) return <CaptureStateView state={{ kind: "checking_permission" }} />;
  if (!cam.permission.granted) {
    return (
      <CaptureStateView
        state={{
          kind: "permission_denied",
          canAskAgain: cam.permission.canAskAgain !== false,
          onRequest: () => {
            void cam.requestPermission();
          },
        }}
      />
    );
  }

  if (cam.queuedOffline) {
    return (
      <CaptureStateView
        state={{ kind: "queued_offline", onBack: () => router.back(), onRetry: cam.resetForRetry }}
      />
    );
  }
  if (cam.reviewRequired) {
    return (
      <CaptureStateView
        state={{
          kind: "review_required",
          reason: cam.reviewRequired.reason,
          confidence: cam.reviewRequired.confidence,
          onRetry: cam.resetForRetry,
          onCancel: () => router.back(),
        }}
      />
    );
  }
  if (cam.noFoodGuidance) {
    return (
      <CaptureStateView
        state={{
          kind: "no_food",
          guidance: cam.noFoodGuidance,
          isDemo: cam.isDemoEvidence,
          onRetry: cam.resetForRetry,
          onSearchManually: () => router.replace("/fuel"),
        }}
      />
    );
  }

  const showLivePreview = cam.candidates.length === 0 && !cam.waterCaptured;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {showLivePreview ? (
        <CameraLivePreview
          facing={cam.facing}
          torchOn={cam.torchOn}
          onBindCamera={cam.bindCameraView}
          onToggleTorch={cam.toggleTorch}
          onToggleFacing={cam.toggleFacing}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.scrollBody}>
          {cam.errorMsg ? <ErrorBanner message={cam.errorMsg} onRetry={cam.resetForRetry} /> : null}
          {cam.waterCaptured ? (
            <WaterConfirmCard
              waterMl={cam.waterMl}
              isDemo={cam.isDemoEvidence}
              onSelectWaterMl={cam.setWaterMl}
            />
          ) : (
            <MealConfirmList
              candidates={cam.candidates}
              cookingRichness={cam.cookingRichness}
              isDemo={cam.isDemoEvidence}
              demoNotice={cam.demoNotice}
              onAdjustWeight={cam.adjustCandidateWeight}
            />
          )}
        </ScrollView>
      )}

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom, SPACING.lg),
            backgroundColor: palette.surface,
            borderTopColor: palette.borderSubtle,
          },
        ]}
      >
        {cam.errorMsg && showLivePreview ? (
          <ErrorBanner message={cam.errorMsg} onRetry={() => void cam.captureLiveEvidence()} />
        ) : null}
        {cam.isMeal && cam.candidates.length === 0 ? (
          <MealPresetControls
            utensilPreset={cam.utensilPreset}
            cookingRichness={cam.cookingRichness}
            onSelectUtensil={cam.setUtensilPreset}
            onSelectRichness={cam.setCookingRichness}
          />
        ) : null}

        <View style={styles.statusRow}>
          <ShieldCheck size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
            {cam.statusMessage}
          </Text>
          <DemoBadge visible={cam.isDemoEvidence} />
        </View>

        {cam.waterCaptured ? (
          <VitalButton
            label={`Save ${formatHydrationMl(cam.waterMl)}`}
            loading={cam.busy}
            onPress={() => void cam.confirmWater()}
          />
        ) : cam.candidates.length > 0 ? (
          <VitalButton
            label="Confirm & Save Meal"
            loading={cam.busy}
            onPress={() => void cam.confirmMeal()}
          />
        ) : (
          <VitalButton
            label="Capture Live Photo"
            loading={cam.busy}
            icon={<Camera size={18} color={palette.accentLimeInk} />}
            onPress={() => void cam.captureLiveEvidence()}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollBody: { padding: SPACING.xl, gap: SPACING.md },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: SPACING.md,
  },
  statusRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
});
