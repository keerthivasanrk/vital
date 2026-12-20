import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface SettingsRowProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  valueText?: string;
  onPress?: () => void;
  switchValue?: boolean;
  onSwitchChange?: (val: boolean) => void;
  danger?: boolean;
}

export function SettingsRow({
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
          onValueChange={(v) => {
            triggerHaptic("light");
            onSwitchChange(v);
          }}
          trackColor={{ false: palette.surfaceElevated, true: palette.accentLime }}
          thumbColor={palette.textPrimary}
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
  return content;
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
