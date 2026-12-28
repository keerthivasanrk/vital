import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { SPACING, TYPE, VitalPalette } from "@/src/theme/tokens";

export interface SwitchColors {
  readonly trackColor: { readonly false: string; readonly true: string };
  readonly thumbColor: string;
  readonly ios_backgroundColor: string;
}

export function getSwitchColors(
  palette: VitalPalette,
  activeTrackColor?: string
): SwitchColors {
  const isDark = palette.mode === "dark";
  const offTrack = isDark ? "#607185" : "#64748B";
  const thumb = isDark ? "#F5F7FA" : "#FFFFFF";
  return {
    trackColor: {
      false: offTrack,
      true: activeTrackColor ?? palette.accentLime,
    },
    thumbColor: thumb,
    ios_backgroundColor: offTrack,
  };
}

interface SettingsRowProps {
  readonly testID?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly icon?: React.ReactNode;
  readonly valueText?: string;
  readonly onPress?: () => void;
  readonly switchValue?: boolean;
  readonly onSwitchChange?: (val: boolean) => void;
  readonly danger?: boolean;
}

export function SettingsRow({
  testID,
  title,
  subtitle,
  icon,
  valueText,
  onPress,
  switchValue,
  onSwitchChange,
  danger = false,
}: SettingsRowProps) {
  const { palette } = useTheme();
  const switchColors = getSwitchColors(palette);

  const content = (
    <View style={[styles.row, { borderBottomColor: palette.divider }]}>
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
      <View style={styles.textWrap}>
        <Text
          style={[
            TYPE.body,
            { color: danger ? palette.error : palette.textPrimary, fontWeight: "500" },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: 2 }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof switchValue === "boolean" && onSwitchChange ? (
        <Switch
          value={switchValue}
          accessibilityLabel={title}
          onValueChange={(v) => {
            triggerHaptic("light");
            onSwitchChange(v);
          }}
          trackColor={switchColors.trackColor}
          thumbColor={switchColors.thumbColor}
          ios_backgroundColor={switchColors.ios_backgroundColor}
        />
      ) : (
        <View style={styles.rightWrap}>
          {valueText ? (
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{valueText}</Text>
          ) : null}
          {onPress ? <ChevronRight size={18} color={palette.textMuted} /> : null}
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={() => {
          triggerHaptic("light");
          onPress();
        }}
        accessibilityRole="button"
        style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
      >
        {content}
      </Pressable>
    );
  }
  return <View testID={testID}>{content}</View>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACING.md,
  },
  iconSlot: { width: 28, alignItems: "center" },
  textWrap: { flex: 1 },
  rightWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
});
