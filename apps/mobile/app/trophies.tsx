import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, Palette, Sparkles } from "lucide-react-native";
import { CosmeticPerksDrawer } from "@/src/components/gamification/CosmeticPerksDrawer";
import { TrophyGridSection } from "@/src/components/gamification/TrophyGridSection";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type RewardsCatalogResponse,
  type TrophyCatalogResponse,
  type TrophyCategoryFilter,
  vitalClient,
} from "@/src/lib/api";
import { formatCosmeticRewardType, formatRankTitle } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function TrophiesScreen() {
  const router = useRouter();
  const toast = useOptionalToast();
  const { palette } = useTheme();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<TrophyCatalogResponse | null>(null);
  const [rewards, setRewards] = useState<RewardsCatalogResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<TrophyCategoryFilter>("all");
  const [showCosmetics, setShowCosmetics] = useState(false);
  const [equippingCode, setEquippingCode] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [trophiesRes, rewardsRes] = await Promise.all([
        vitalClient.getTrophies(),
        vitalClient.getRewards(),
      ]);
      setCatalog(trophiesRes);
      setRewards(rewardsRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Trophy Case.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  async function handleEquip(code: string): Promise<void> {
    if (equippingCode) return;
    setEquippingCode(code);
    setErrorMsg(null);
    try {
      const res = await vitalClient.equipReward(code);
      toast?.showToast({ tone: "success", message: `Equipped ${res.title}` });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not equip cosmetic perk.");
    } finally {
      setEquippingCode(null);
    }
  }

  const equippedEntries = Object.entries(rewards?.equipped ?? {});

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="trophies-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Trophy Case</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {rewards
              ? `Level ${formatNumber(rewards.level)} · ${formatRankTitle(rewards.title)}`
              : "69 trophies & cosmetic perks"}
          </Text>
        </View>
        <VitalButton
          testID="open-cosmetics-drawer-btn"
          label="Perks"
          variant="ai"
          compact
          icon={<Palette size={15} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
          onPress={() => setShowCosmetics(true)}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadAll()} /> : null}

        <VitalSurface style={styles.perksBanner}>
          <View style={styles.rowBetween}>
            <View style={styles.bannerCopy}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                Cosmetic Perks ({formatNumber(rewards?.items.length ?? 12)})
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {equippedEntries.length > 0
                  ? equippedEntries
                      .map(([slot, code]) => `${formatCosmeticRewardType(slot)}: ${code.replace(/_/g, " ")}`)
                      .join(" · ")
                  : "Frames, Orb Skins, Flex Styles & Aura Themes — zero paywalls."}
              </Text>
            </View>
            <View style={styles.bannerActions}>
              <VitalButton
                testID="trophies-open-flex-btn"
                label="Flex Studio"
                variant="secondary"
                compact
                icon={<Sparkles size={14} color={palette.accentLimeText} />}
                onPress={() => router.push("/flex-card")}
              />
            </View>
          </View>
        </VitalSurface>

        {loading && !catalog ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : (
          <TrophyGridSection
            trophies={catalog?.items ?? []}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            unlockedCount={catalog?.unlocked_count ?? 0}
            totalTrophies={catalog?.total_trophies ?? 0}
          />
        )}
      </ScrollView>

      <CosmeticPerksDrawer
        visible={showCosmetics}
        onClose={() => setShowCosmetics(false)}
        rewardsCatalog={rewards}
        equippingCode={equippingCode}
        onEquip={(code) => void handleEquip(code)}
      />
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
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.md, paddingBottom: 40 },
  perksBanner: { gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  bannerCopy: { flex: 1, minWidth: 180, gap: 2 },
  bannerActions: { flexDirection: "row", gap: 8 },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
