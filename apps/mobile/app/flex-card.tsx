import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, BookmarkCheck, Share2 } from "lucide-react-native";
import { SkiaFlexCardCanvas } from "@/src/components/gamification/SkiaFlexCardCanvas";
import { useFlexCardStudio } from "@/src/components/gamification/useFlexCardStudio";
import { Badge } from "@/src/components/ui/Badge";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { FlexCardKind, FlexCardStyleKey } from "@/src/lib/api";
import {
  formatFlexCardKind,
  formatFlexCardStyle,
  formatFlexVerificationBadge,
} from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const CARD_KINDS: readonly FlexCardKind[] = [
  "rhythm_milestone",
  "pr",
  "level",
  "league",
  "battle",
];
const STYLE_KEYS: readonly FlexCardStyleKey[] = ["aura_dark", "aura_lime", "flex_aura_prism"];

export default function FlexCardStudioScreen() {
  const router = useRouter();
  const { displayName } = useAuth();
  const { palette } = useTheme();
  const studio = useFlexCardStudio(displayName);
  const { loadContext } = studio;

  useFocusEffect(
    useCallback(() => {
      void loadContext();
    }, [loadContext])
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="flex-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Flex Card Studio</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Privacy-safe milestone cards rendered in Aura
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {studio.errorMsg ? (
          <ErrorBanner message={studio.errorMsg} onRetry={() => void loadContext()} />
        ) : null}

        <SkiaFlexCardCanvas
          canvasRef={studio.canvasRef}
          cardKind={studio.cardKind}
          styleKey={studio.styleKey}
          title={studio.defaults.title}
          metricSummary={studio.defaults.metricSummary}
          athleteName={displayName || "VITAL Athlete"}
          hideBodyWeight={studio.hideBodyWeight}
          verificationBadge={studio.badge}
        />

        <VitalSurface style={{ gap: SPACING.md }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>MILESTONE TEMPLATE</Text>
          <View style={styles.chipRow}>
            {CARD_KINDS.map((kind) => {
              const active = studio.cardKind === kind;
              return (
                <Pressable
                  key={kind}
                  testID={`flex-kind-${kind}`}
                  onPress={() => studio.setCardKind(kind)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                  ]}
                >
                  <Text
                    style={[
                      TYPE.caption,
                      {
                        color: active ? palette.accentLimeInk : palette.textPrimary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {formatFlexCardKind(kind)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>VISUAL STYLE</Text>
          <View style={styles.chipRow}>
            {STYLE_KEYS.map((key) => {
              const active = studio.styleKey === key;
              return (
                <Pressable
                  key={key}
                  testID={`flex-style-${key}`}
                  onPress={() => studio.setStyleKey(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated },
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
                    {formatFlexCardStyle(key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Toggle
            testID="flex-hide-weight-toggle"
            label="Hide Body Weight"
            subtitle="Keeps weight metrics private on every exported card"
            value={studio.hideBodyWeight}
            onValueChange={studio.setHideBodyWeight}
          />

          <View style={styles.actionRow}>
            <VitalButton
              testID="flex-save-btn"
              label="Save Card"
              loading={studio.saving}
              icon={<BookmarkCheck size={16} color={palette.accentLimeInk} />}
              onPress={() => void studio.handleSave()}
              style={{ flex: 1 }}
            />
            <VitalButton
              testID="flex-share-btn"
              label="Share Card"
              variant="secondary"
              loading={studio.sharing}
              icon={<Share2 size={16} color={palette.textPrimary} />}
              onPress={() => void studio.handleShare()}
              style={{ flex: 1 }}
            />
          </View>
        </VitalSurface>

        {studio.savedCards.length > 0 ? (
          <VitalSurface style={{ gap: SPACING.sm }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Recent Saved Cards</Text>
            {studio.savedCards.slice(0, 3).map((card) => (
              <View key={card.id} style={styles.savedRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{card.title}</Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {card.metric_summary}
                  </Text>
                </View>
                <Badge tone="cyan" label={formatFlexVerificationBadge(card.verification_tier)} />
              </View>
            ))}
          </VitalSurface>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  headerText: { flex: 1, gap: 2 },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.lg, paddingBottom: 40 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: { flexDirection: "row", gap: SPACING.sm },
  savedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
