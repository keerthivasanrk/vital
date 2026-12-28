import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Eye, MessageSquareLock, Scale } from "lucide-react-native";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatAccountPostVisibility, formatAllowMessagesFrom } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const POST_VISIBILITY_OPTIONS = ["friends", "public", "private"] as const;
const MESSAGE_ALLOW_OPTIONS = ["chasers", "friends", "everyone", "none"] as const;

interface AccountSocialPrivacySectionProps {
  readonly defaultPostVisibility: string;
  readonly onSelectDefaultPostVisibility: (val: string) => void;
  readonly allowMessagesFrom: string;
  readonly onSelectAllowMessagesFrom: (val: string) => void;
  readonly onOpenModerationStatus: () => void;
}

export function AccountSocialPrivacySection({
  defaultPostVisibility,
  onSelectDefaultPostVisibility,
  allowMessagesFrom,
  onSelectAllowMessagesFrom,
  onOpenModerationStatus,
}: AccountSocialPrivacySectionProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.titleRow}>
          <Eye size={17} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Default Post Visibility
          </Text>
        </View>
        <View style={styles.chipRow}>
          {POST_VISIBILITY_OPTIONS.map((opt) => {
            const active = defaultPostVisibility === opt;
            return (
              <Pressable
                key={opt}
                testID={`post-visibility-${opt}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Default post visibility ${formatAccountPostVisibility(opt)}`}
                onPress={() => onSelectDefaultPostVisibility(opt)}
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
                  {formatAccountPostVisibility(opt)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.titleRow, { marginTop: SPACING.xs }]}>
          <MessageSquareLock size={17} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Allow Messages From</Text>
        </View>
        <View style={styles.chipRow}>
          {MESSAGE_ALLOW_OPTIONS.map((opt) => {
            const active = allowMessagesFrom === opt;
            return (
              <Pressable
                key={opt}
                testID={`allow-messages-${opt}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Allow messages from ${formatAllowMessagesFrom(opt)}`}
                onPress={() => onSelectAllowMessagesFrom(opt)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentLimeSoft : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    {
                      color: active ? palette.accentLimeText : palette.textPrimary,
                      fontWeight: "700",
                    },
                  ]}
                >
                  {formatAllowMessagesFrom(opt)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>TRUST &amp; SAFETY</Text>
      <VitalSurface>
        <SettingsRow
          title="Trust, Appeals & Grievance Officer"
          subtitle="India IT Rules 2021 SLAs, reports, appeals & Tele-MANAS"
          icon={<Scale size={18} color={palette.accentAI} />}
          onPress={onOpenModerationStatus}
        />
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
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
