import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Languages } from "lucide-react-native";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import type { SupportedLocale } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const LANGUAGE_OPTIONS: readonly {
  readonly code: SupportedLocale;
  readonly nativeLabel: string;
}[] = [
  { code: "en", nativeLabel: "English" },
  { code: "hi", nativeLabel: "हिन्दी" },
  { code: "ta", nativeLabel: "தமிழ்" },
] as const;

export interface AccountLanguageSelectorProps {
  readonly onLocaleChanged?: (next: SupportedLocale) => void;
}

export function AccountLanguageSelector({ onLocaleChanged }: AccountLanguageSelectorProps) {
  const { palette } = useTheme();
  const { locale, setLocale, t } = useLocale();

  function handleSelect(code: SupportedLocale): void {
    triggerHaptic("selection");
    void setLocale(code, true);
    onLocaleChanged?.(code);
  }

  return (
    <View style={styles.wrap} testID="account-language-selector">
      <View style={styles.titleRow}>
        <Languages size={17} color={palette.accentCyan} />
        <Text style={[TYPE.bodyStrong, styles.titleText, { color: palette.textPrimary }]}>
          {t("accountAppearance.languageTitle")}
        </Text>
      </View>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {t("accountAppearance.languageSubtitle")}
      </Text>
      <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel={t("accountAppearance.languageTitle")}>
        {LANGUAGE_OPTIONS.map((item) => {
          const active = locale === item.code;
          return (
            <Pressable
              key={item.code}
              testID={`language-option-${item.code}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, selected: active }}
              accessibilityLabel={item.nativeLabel}
              onPress={() => handleSelect(item.code)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  {
                    color: active ? palette.accentCyan : palette.textPrimary,
                    fontWeight: "700",
                  },
                ]}
              >
                {item.nativeLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.xs + 2, paddingTop: SPACING.xs },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  titleText: { flexShrink: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 2 },
  chip: {
    minWidth: 76,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
