import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from "react-native";
import { Search, X } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface SearchBarProps {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly onSubmit?: () => void;
  readonly onClear?: () => void;
  readonly placeholder?: string;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly clearLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function SearchBar({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder = "Search...",
  loading = false,
  disabled = false,
  error = false,
  focused = false,
  accessibilityLabel = "Search",
  clearLabel = "Clear search",
  testID,
  style,
}: SearchBarProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const isFocused = focused || internalFocused;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const canClear = value.length > 0 && !loading && !disabled;

  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : palette.borderSubtle;

  return (
    <View style={[styles.wrap, style]}>
      <View
        style={[
          styles.field,
          {
            backgroundColor: hasError ? palette.errorSoft : palette.surfaceMuted,
            borderColor,
            borderWidth: isFocused || hasError ? 1.5 : 1,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <View style={styles.leadingIcon} accessible={false}>
          <Search
            size={18}
            color={hasError ? palette.errorText : isFocused ? palette.accentCyan : palette.textMuted}
          />
        </View>

        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          onFocus={() => setInternalFocused(true)}
          onBlur={() => setInternalFocused(false)}
          editable={!disabled && !loading}
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel={accessibilityLabel}
          style={[TYPE.body, styles.input, { color: palette.textPrimary }]}
        />

        {loading ? (
          <View style={styles.trailingSlot}>
            <ActivityIndicator size="small" color={palette.accentLimeText} />
          </View>
        ) : canClear ? (
          <Pressable
            onPress={() => {
              triggerHaptic("selection");
              onChangeText("");
              onClear?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
            style={({ pressed }) => [
              styles.trailingSlot,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <X size={18} color={palette.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {errorMessage ? (
        <Text accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING.xs,
  },
  field: {
    minHeight: 48,
    borderRadius: RADII.md,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    gap: SPACING.sm,
  },
  leadingIcon: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minHeight: 44,
    paddingVertical: SPACING.sm,
  },
  trailingSlot: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
