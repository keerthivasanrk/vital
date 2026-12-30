import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EyeOff, Palette, Vibrate } from "lucide-react-native";
import { AccountLanguageSelector } from "@/src/components/account/AccountLanguageSelector";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { formatThemeMode } from "@/src/lib/copy";
import { RADII, SPACING, type ThemeMode, TYPE } from "@/src/theme/tokens";

const THEME_MODES = ["system", "dark", "light"] as const;

export interface AccountAppearanceSectionProps {
  readonly themeMode: ThemeMode;
  readonly onSelectThemeMode: (mode: ThemeMode) => void;
  readonly reducedMotion: boolean;
  readonly onToggleReducedMotion: (val: boolean) => void;
  readonly hapticsEnabled: boolean;
  readonly onToggleHaptics: (val: boolean) => void;
  readonly noNumbersMode?: boolean;
  readonly onToggleNoNumbersMode?: (val: boolean) => void;
  readonly hideWeightTrends?: boolean;
  readonly onToggleHideWeightTrends?: (val: boolean) => void;
}

export function AccountAppearanceSection({
  themeMode,
  onSelectThemeMode,
  reducedMotion,
  onToggleReducedMotion,
  hapticsEnabled,
  onToggleHaptics,
  noNumbersMode = false,
  onToggleNoNumbersMode,
  hideWeightTrends = false,
  onToggleHideWeightTrends,
}: AccountAppearanceSectionProps) {
  const { palette } = useTheme();
  const { t } = useLocale();

  return (
    <>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {t("accountAppearance.sectionTitle")}
      </Text>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.sectionTitleRow}>
          <Palette size={17} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {t("accountAppearance.themeTitle")}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {THEME_MODES.map((m) => {
            const active = themeMode === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Set theme to ${formatThemeMode(m)}`}
                onPress={() => onSelectThemeMode(m)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatThemeMode(m)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <AccountLanguageSelector />
        <SettingsRow
          title={t("accountAppearance.reducedMotionTitle")}
          subtitle={t("accountAppearance.reducedMotionSubtitle")}
          switchValue={reducedMotion}
          onSwitchChange={onToggleReducedMotion}
        />
        <SettingsRow
          title={t("accountAppearance.hapticsTitle")}
          subtitle={t("accountAppearance.hapticsSubtitle")}
          icon={<Vibrate size={18} color={palette.accentCyan} />}
          switchValue={hapticsEnabled}
          onSwitchChange={onToggleHaptics}
        />
        <SettingsRow
          title={t("accountAppearance.noNumbersTitle")}
          subtitle={t("accountAppearance.noNumbersSubtitle")}
          icon={<EyeOff size={18} color={palette.accentAI} />}
          switchValue={noNumbersMode}
          onSwitchChange={(val) => onToggleNoNumbersMode?.(val)}
        />
        <SettingsRow
          title={t("accountAppearance.hideWeightTrendsTitle")}
          subtitle={t("accountAppearance.hideWeightTrendsSubtitle")}
          icon={<EyeOff size={18} color={palette.textSecondary} />}
          switchValue={hideWeightTrends}
          onSwitchChange={(val) => onToggleHideWeightTrends?.(val)}
        />
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
