import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { AlertTriangle, Camera, CloudOff, Search } from "lucide-react-native";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export type CaptureOverlayState =
  | { readonly kind: "checking_permission" }
  | { readonly kind: "permission_denied"; readonly canAskAgain: boolean; readonly onRequest: () => void }
  | { readonly kind: "queued_offline"; readonly onBack: () => void; readonly onRetry: () => void }
  | { readonly kind: "review_required"; readonly reason: string; readonly confidence: number; readonly onRetry: () => void; readonly onCancel: () => void }
  | { readonly kind: "no_food"; readonly guidance: string; readonly isDemo: boolean; readonly onRetry: () => void; readonly onSearchManually: () => void };

export function CaptureStateView({ state }: { readonly state: CaptureOverlayState }) {
  const { palette } = useTheme();

  switch (state.kind) {
    case "checking_permission":
      return (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <Text style={[TYPE.body, { color: palette.textSecondary }]}>Checking camera permission...</Text>
        </View>
      );
    case "permission_denied":
      return (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <Camera size={36} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            Camera Access Required
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
            {state.canAskAgain
              ? "VITAL activates the camera only when you verify an activity — never in the background."
              : "Camera permission was denied in system settings. Enable camera access in Settings to verify live activities."}
          </Text>
          {state.canAskAgain ? (
            <VitalButton label="Allow Camera Access" onPress={state.onRequest} />
          ) : (
            <VitalButton label="Open Device Settings" onPress={() => Linking.openSettings()} />
          )}
        </View>
      );
    case "queued_offline":
      return (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <CloudOff size={40} color={palette.warning} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            Pending Sync (Queued Offline)
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
            Your live camera capture was saved securely on-device. Retry syncing from Today once you are back online.
          </Text>
          <VitalButton label="Back to Today" onPress={state.onBack} />
          <VitalButton label="Capture Another" variant="secondary" onPress={state.onRetry} />
        </View>
      );
    case "review_required":
      return (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <AlertTriangle size={40} color={palette.warning} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            Clearer Capture Needed ({formatNumber(Math.round(state.confidence * 100))}%)
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary, textAlign: "center" }]}>
            {state.reason} Try enabling Torch in low light or framing the activity clearly.
          </Text>
          <VitalButton label="Retry Capture" onPress={state.onRetry} />
          <VitalButton label="Cancel" variant="ghost" onPress={state.onCancel} />
        </View>
      );
    case "no_food":
      return (
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <VitalSurface elevated style={styles.guidanceCard}>
            <View style={styles.guidanceHeader}>
              <AlertTriangle size={22} color={palette.warning} />
              <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
                No Food Detected Clearly
              </Text>
            </View>
            <DemoBadge visible={state.isDemo} />
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{state.guidance}</Text>
            <VitalButton label="Retry Capture" onPress={state.onRetry} />
            <VitalButton
              label="Search Manually in FUEL"
              variant="secondary"
              icon={<Search size={16} color={palette.textPrimary} />}
              onPress={state.onSearchManually}
            />
          </VitalSurface>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  guidanceCard: { width: "100%", gap: SPACING.md },
  guidanceHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
});
