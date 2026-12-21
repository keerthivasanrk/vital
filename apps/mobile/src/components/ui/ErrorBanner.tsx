import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { AlertCircle } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface ErrorBannerProps {
  readonly message: string;
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
}

export function ErrorBanner({
  message,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  const { palette } = useTheme();
  const isDark = palette.mode === "dark";
  const textColor = isDark ? "#FECACA" : "#991B1B";
  const iconColor = isDark ? "#FCA5A5" : "#DC2626";
  const bgColor = isDark ? "rgba(248, 113, 113, 0.12)" : "#FEF2F2";

  return (
    <VitalSurface
      style={{
        ...styles.container,
        borderColor: palette.error,
        backgroundColor: bgColor,
      }}
    >
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={styles.row}
      >
        <AlertCircle size={18} color={iconColor} style={styles.icon} />
        <Text style={[TYPE.secondary, { color: textColor, flex: 1 }]}>{message}</Text>
      </View>
      {onRetry ? (
        <VitalButton label={retryLabel} variant="secondary" compact onPress={onRetry} />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  icon: {
    marginTop: 2,
  },
});
