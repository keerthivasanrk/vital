import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Palette, ShieldCheck, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { BottomSheet } from "@/src/components/ui/BottomSheet";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { RewardsCatalogResponse } from "@/src/lib/api";
import { formatCosmeticRewardType, formatRankTitle } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CosmeticPerksDrawerProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly rewardsCatalog: RewardsCatalogResponse | null;
  readonly equippingCode: string | null;
  readonly onEquip: (code: string) => void;
}

export function CosmeticPerksDrawer({
  visible,
  onClose,
  rewardsCatalog,
  equippingCode,
  onEquip,
}: CosmeticPerksDrawerProps) {
  const { palette } = useTheme();
  const items = rewardsCatalog?.items ?? [];
  const levels = rewardsCatalog?.levels ?? [];
  const currentLevel = rewardsCatalog?.level ?? 1;
  const currentTitle = formatRankTitle(rewardsCatalog?.title ?? "Beginner");

  return (
    <BottomSheet
      testID="cosmetic-perks-drawer"
      visible={visible}
      onClose={onClose}
      title="Cosmetic Perks & Ranks"
      subtitle={`Level ${formatNumber(currentLevel)} · ${currentTitle}`}
      maxHeight={560}
    >
      <VitalSurface elevated style={styles.noticeCard}>
        <View style={styles.rowInline}>
          <ShieldCheck size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Purely Cosmetic · Zero Paywalls
          </Text>
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Unlock frames, orb skins, Flex styles, and themes by building consistent healthy days.
          Perks never add competitive boosts.
        </Text>
      </VitalSurface>

      {levels.length > 0 ? (
        <View style={styles.rankSection}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>RANK LADDER</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rankRow}
          >
            {levels.map((tier) => (
              <Badge
                key={tier.title}
                tone={tier.unlocked ? "lime" : "neutral"}
                label={`Lv ${formatNumber(tier.min_level)} · ${formatRankTitle(tier.title)}`}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title="No cosmetic perks loaded yet"
          description="Keep building healthy days to unlock frames, orb skins, Flex styles, and themes."
          accent="ai"
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const typeLabel = formatCosmeticRewardType(item.reward_type);
            const busy = equippingCode === item.code;
            const actionLabel = item.is_equipped
              ? "Equipped"
              : item.unlocked
                ? "Equip"
                : `Level ${formatNumber(item.required_level)}`;

            return (
              <VitalSurface
                key={item.code}
                testID={`cosmetic-perk-${item.code}`}
                elevated={item.is_equipped}
                style={styles.perkRow}
              >
                <View style={styles.perkInfo}>
                  <View style={styles.rowInline}>
                    {item.reward_type === "orb_skin" ? (
                      <Sparkles size={15} color={palette.accentAIText} />
                    ) : (
                      <Palette size={15} color={palette.accentCyan} />
                    )}
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {item.title}
                    </Text>
                  </View>
                  <View style={styles.badgeRow}>
                    <Badge tone="cyan" label={typeLabel} />
                    <Badge
                      tone={item.unlocked ? "lime" : "neutral"}
                      label={`Lv ${formatNumber(item.required_level)}`}
                    />
                    {item.is_equipped ? <Badge tone="success" label="Active" /> : null}
                  </View>
                </View>

                <VitalButton
                  testID={`equip-perk-${item.code}`}
                  label={actionLabel}
                  compact
                  variant={item.is_equipped ? "secondary" : item.unlocked ? "primary" : "ghost"}
                  disabled={!item.unlocked || item.is_equipped || Boolean(equippingCode)}
                  loading={busy}
                  onPress={() => onEquip(item.code)}
                />
              </VitalSurface>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  noticeCard: { gap: SPACING.xs },
  rowInline: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  rankSection: { gap: SPACING.xs },
  rankRow: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  list: { gap: SPACING.sm },
  perkRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  perkInfo: { flex: 1, minWidth: 180, gap: 6 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
