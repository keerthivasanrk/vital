import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Shield } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import type { BattleCategory, BattleVisibility, HandicapMode } from "@/src/lib/api";
import {
  formatBattleCategory,
  formatBattleVisibility,
  formatHandicapMode,
} from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export const ETHICAL_BATTLE_CATEGORIES: readonly BattleCategory[] = [
  "consistency",
  "steps",
  "hydration",
  "workouts",
  "calisthenics",
  "prs",
] as const;

const VISIBILITY_OPTIONS: readonly BattleVisibility[] = [
  "private",
  "friends",
  "public",
  "crew",
] as const;

const HANDICAP_OPTIONS: readonly HandicapMode[] = ["improvement", "raw"] as const;

export interface ChaserPickerItem {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
}

interface BattleWizardOptionsProps {
  readonly category: BattleCategory;
  readonly onSelectCategory: (cat: BattleCategory) => void;
  readonly visibility: BattleVisibility;
  readonly onSelectVisibility: (vis: BattleVisibility) => void;
  readonly handicapMode: HandicapMode;
  readonly onSelectHandicapMode: (mode: HandicapMode) => void;
  readonly chasers: readonly ChaserPickerItem[];
  readonly selectedInvitees: readonly string[];
  readonly onToggleInvitee: (userId: string) => void;
}

export function BattleWizardOptions({
  category,
  onSelectCategory,
  visibility,
  onSelectVisibility,
  handicapMode,
  onSelectHandicapMode,
  chasers,
  selectedInvitees,
  onToggleInvitee,
}: BattleWizardOptionsProps) {
  const { palette } = useTheme();

  return (
    <>
      <View style={styles.group}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>CATEGORY</Text>
        <View style={styles.chipWrap}>
          {ETHICAL_BATTLE_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                testID={`wizard-cat-${cat}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectCategory(cat)}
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
                  {formatBattleCategory(cat)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <View style={styles.sectionTitle}>
          <Shield size={14} color={palette.accentCyan} />
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIVACY &amp; SCORING</Text>
        </View>
        <View style={styles.chipWrap}>
          {VISIBILITY_OPTIONS.map((vis) => {
            const active = visibility === vis;
            return (
              <Pressable
                key={vis}
                testID={`wizard-vis-${vis}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectVisibility(vis)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatBattleVisibility(vis)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.chipWrap}>
          {HANDICAP_OPTIONS.map((mode) => {
            const active = handicapMode === mode;
            return (
              <Pressable
                key={mode}
                testID={`wizard-handicap-${mode}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectHandicapMode(mode)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentAISoft : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentAIText : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatHandicapMode(mode)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {chasers.length > 0 ? (
        <View style={styles.group}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            INVITE CHASERS (OPTIONAL)
          </Text>
          <View style={styles.chipWrap}>
            {chasers.map((u) => {
              const selected = selectedInvitees.includes(u.user_id);
              return (
                <Pressable
                  key={u.user_id}
                  testID={`wizard-invitee-${u.user_id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => onToggleInvitee(u.user_id)}
                  style={[
                    styles.chip,
                    { backgroundColor: selected ? palette.accentLimeSoft : palette.surfaceElevated },
                  ]}
                >
                  <Text
                    style={[
                      TYPE.caption,
                      {
                        color: selected ? palette.accentLimeText : palette.textPrimary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {u.display_name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  group: { gap: SPACING.xs + 2 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 56,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
