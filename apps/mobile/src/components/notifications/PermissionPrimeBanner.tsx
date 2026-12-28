import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BellRing } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface PermissionPrimeBannerProps {
  readonly visible: boolean;
  readonly loading?: boolean;
  readonly expoGo?: boolean;
  readonly onEnable: () => void;
  readonly onDismiss: () => void;
}

export function PermissionPrimeBanner({
  visible,
  loading = false,
  expoGo = false,
  onEnable,
  onDismiss,
}: PermissionPrimeBannerProps) {
  const { palette } = useTheme();
  if (!visible) return null;

  return (
    <VitalSurface
      testID="permission-prime-banner"
      elevated
      style={[styles.card, { borderColor: palette.accentCyan }]}
    >
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: palette.accentCyanSoft }]}>
          <BellRing size={18} color={palette.accentCyan} />
        </View>
        <View style={styles.copyWrap}>
          <Badge tone="cyan" label="In-Context Reminders" />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Gentle nudges, on your terms
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {expoGo
              ? "Enable local reminders in Expo Go with quiet hours and a daily cap. Remote push requires an EAS Dev Build."
              : "Enable reminders when helpful. You control quiet hours, tone, and your daily limit anytime."}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <VitalButton
          testID="prime-enable-btn"
          label="Enable Reminders"
          compact
          loading={loading}
          onPress={onEnable}
          style={styles.flexBtn}
        />
        <VitalButton
          testID="prime-dismiss-btn"
          label="Not now"
          variant="ghost"
          compact
          disabled={loading}
          onPress={onDismiss}
        />
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md, borderWidth: 1 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  copyWrap: { flex: 1, gap: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  flexBtn: { flexGrow: 1 },
});
