import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Activity, Bell, Camera } from "lucide-react-native";
import type { PermissionsDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Toggle } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingPermissionsStepProps {
  readonly value: PermissionsDraft;
  readonly onChange: (next: PermissionsDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export function OnboardingPermissionsStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingPermissionsStepProps) {
  const { palette } = useTheme();

  return (
    <StepShell
      step={12}
      title="Permissions, only when you need them"
      subtitle="VITAL never surprises you with sudden system popups. Review how each device permission works before enabling."
      whyWeAsk="Explaining permission boundaries upfront keeps private camera evidence isolated and notifications calm."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel="Skip for now"
      onSecondary={onSkip}
    >
      <Card variant="standard" domain="flow" style={styles.card}>
        <View style={styles.iconHead}>
          <Camera size={18} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Camera · Private Bucket Isolation
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Verification photos are stored exclusively in vital-evidence-private with short-lived
          signed URLs—strictly isolated from public Pulse posts. Facial embeddings are never
          collected.
        </Text>
        <Toggle
          testID="perm-camera-toggle"
          label="Ready to allow camera when verifying"
          value={value.cameraPrePromptAck}
          onValueChange={(cameraPrePromptAck) => onChange({ ...value, cameraPrePromptAck })}
        />
      </Card>

      <Card variant="standard" domain="vita" style={styles.card}>
        <View style={styles.iconHead}>
          <Bell size={18} color={palette.accentAIText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Notifications · Quiet Hours Protected
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Gentle reminders respect your daily reminder cap and quiet hours. Zero FOMO or
          streak-shame alerts.
        </Text>
        <Toggle
          testID="perm-notifications-toggle"
          label="Ready for calm reminders"
          value={value.notificationsPrePromptAck}
          onValueChange={(notificationsPrePromptAck) =>
            onChange({ ...value, notificationsPrePromptAck })
          }
        />
      </Card>

      <Card variant="standard" domain="train" style={styles.card}>
        <View style={styles.iconHead}>
          <Activity size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Health Connect / Apple Health
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Sync steps, sleep duration, and heart rate on demand. Disconnecting takes one tap in
          Account Centre.
        </Text>
        <Toggle
          testID="perm-health-sync-toggle"
          label="Ready to connect health sensors later"
          value={value.healthSyncPrePromptAck}
          onValueChange={(healthSyncPrePromptAck) =>
            onChange({ ...value, healthSyncPrePromptAck })
          }
        />
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  iconHead: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
});
