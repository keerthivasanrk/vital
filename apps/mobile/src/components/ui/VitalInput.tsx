import React from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface VitalInputProps extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string | null;
}

export function VitalInput({ label, helper, error, style, ...rest }: VitalInputProps) {
  const { palette } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={palette.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: palette.surfaceMuted,
            color: palette.textPrimary,
            borderColor: error ? palette.error : palette.borderSubtle,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={[TYPE.caption, { color: palette.error }]}>{error}</Text>
      ) : helper ? (
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.xs },
  input: {
    minHeight: 48,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderWidth: 1,
    fontSize: 15,
  },
});
