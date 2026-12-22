import React from "react";
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { AlertCircle, AlertTriangle, Info, ShieldAlert, X } from "lucide-react-native";
import { IconButton, SecondaryButton } from "@/src/components/ui/Button";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE, type VitalPalette } from "@/src/theme/tokens";

export type BannerTone = "safety" | "info" | "warning" | "error";

export interface BannerProps {
  readonly tone: BannerTone;
  readonly title?: string;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly onDismiss?: () => void;
  readonly dismissLabel?: string;
  readonly icon?: React.ReactNode;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface BannerVisuals {
  readonly background: string;
  readonly border: string;
  readonly titleColor: string;
  readonly bodyColor: string;
  readonly iconColor: string;
  readonly defaultIcon: React.ReactNode;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled banner tone: ${String(value)}`);
}

function resolveBannerVisuals(tone: BannerTone, palette: VitalPalette): BannerVisuals {
  const isDark = palette.mode === "dark";
  switch (tone) {
    case "safety": {
      const iconColor = isDark ? palette.accentAI : "#4C1D95";
      return {
        background: palette.accentAISoft,
        border: palette.accentAI,
        titleColor: iconColor,
        bodyColor: palette.textPrimary,
        iconColor,
        defaultIcon: <ShieldAlert size={18} color={iconColor} />,
      };
    }
    case "info": {
      const iconColor = isDark ? "#7DD3FC" : palette.info;
      return {
        background: palette.infoSoft,
        border: palette.info,
        titleColor: iconColor,
        bodyColor: isDark ? "#E0F2FE" : "#0C4A6E",
        iconColor,
        defaultIcon: <Info size={18} color={iconColor} />,
      };
    }
    case "warning": {
      const iconColor = isDark ? "#FDE68A" : "#92400E";
      return {
        background: palette.warningSoft,
        border: palette.warning,
        titleColor: iconColor,
        bodyColor: isDark ? "#FEF3C7" : "#78350F",
        iconColor,
        defaultIcon: <AlertTriangle size={18} color={iconColor} />,
      };
    }
    case "error": {
      const iconColor = isDark ? "#FCA5A5" : palette.errorText;
      return {
        background: isDark ? "rgba(248, 113, 113, 0.14)" : "#FEF2F2",
        border: palette.error,
        titleColor: isDark ? "#FECACA" : "#991B1B",
        bodyColor: isDark ? "#FECACA" : "#7F1D1D",
        iconColor,
        defaultIcon: <AlertCircle size={18} color={iconColor} />,
      };
    }
    default:
      return assertNever(tone);
  }
}

export function Banner({
  tone,
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  dismissLabel = "Dismiss banner",
  icon,
  testID,
  style,
}: BannerProps) {
  const { palette } = useTheme();
  const visuals = resolveBannerVisuals(tone, palette);

  return (
    <View
      testID={testID}
      accessibilityRole={tone === "error" || tone === "warning" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        {
          backgroundColor: visuals.background,
          borderColor: visuals.border,
        },
        style,
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.iconSlot} accessible={false}>
          {icon ?? visuals.defaultIcon}
        </View>
        <View style={styles.copyWrap}>
          {title ? (
            <Text style={[TYPE.bodyStrong, { color: visuals.titleColor }]}>{title}</Text>
          ) : null}
          <Text style={[TYPE.secondary, { color: visuals.bodyColor }]}>{message}</Text>
        </View>
        {onDismiss ? (
          <IconButton
            variant="ghost"
            accessibilityLabel={dismissLabel}
            onPress={onDismiss}
            icon={<X size={16} color={visuals.titleColor} />}
          />
        ) : null}
      </View>

      {actionLabel && onAction ? (
        <View style={styles.actionRow}>
          <SecondaryButton label={actionLabel} compact onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  iconSlot: {
    marginTop: 2,
  },
  copyWrap: {
    flex: 1,
    gap: 2,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
});

export { Pressable };
