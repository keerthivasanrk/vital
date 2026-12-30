import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, CreditCard, Sprout } from "lucide-react-native";
import { CoachCardItem } from "@/src/components/marketplace/CoachCardItem";
import {
  filterDisplayedCoaches,
  groupOffersByCoach,
} from "@/src/components/marketplace/coachDirectoryHelpers";
import { CoachFiltersPanel } from "@/src/components/marketplace/CoachFiltersPanel";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { type CoachSummary, type MarketplaceOffer, vitalClient } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

const CoachRowSeparator = () => <View style={styles.separator} />;

export default function CoachesDirectoryScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState("all");
  const [language, setLanguage] = useState("all");
  const [offerType, setOfferType] = useState("all");
  const [maxPriceInr, setMaxPriceInr] = useState<number | null>(null);
  const [coaches, setCoaches] = useState<readonly CoachSummary[]>([]);
  const [offers, setOffers] = useState<readonly MarketplaceOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMarketplace = useCallback(async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const qVal = query.trim() || undefined;
      const specVal = specialty === "all" ? undefined : specialty;
      const langVal = language === "all" ? undefined : language;
      const offerVal = offerType === "all" ? undefined : offerType;
      const [coachesRes, offersRes] = await Promise.all([
        vitalClient.listCoaches({ query: qVal, specialty: specVal, language: langVal }),
        vitalClient.listOffers({
          query: qVal,
          category: specVal,
          offerType: offerVal,
          language: langVal,
          maxPriceInr: maxPriceInr ?? undefined,
        }),
      ]);
      setCoaches(coachesRes.items);
      setOffers(offersRes.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load coaches.");
    } finally {
      setLoading(false);
    }
  }, [language, maxPriceInr, offerType, query, specialty]);

  useFocusEffect(
    useCallback(() => {
      void loadMarketplace();
    }, [loadMarketplace])
  );

  async function handleSeedDemo(): Promise<void> {
    if (seeding) return;
    setSeeding(true);
    setErrorMsg(null);
    try {
      await vitalClient.seedMarketplaceDemo();
      await loadMarketplace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not seed sample coaches.");
    } finally {
      setSeeding(false);
    }
  }

  function resetFilters(): void {
    setQuery("");
    setSpecialty("all");
    setLanguage("all");
    setOfferType("all");
    setMaxPriceInr(null);
  }

  const offersByCoach = useMemo(() => groupOffersByCoach(offers), [offers]);

  const displayedCoaches = useMemo(
    () => filterDisplayedCoaches({ coaches, offers, offerType, maxPriceInr }),
    [coaches, maxPriceInr, offerType, offers]
  );

  const hasDemoEntries = displayedCoaches.some((c) => c.is_demo);
  const hasActiveFilter =
    Boolean(query.trim()) ||
    specialty !== "all" ||
    language !== "all" ||
    offerType !== "all" ||
    maxPriceInr !== null;

  const listHeader = (
    <View style={styles.listHeader}>
      <CoachFiltersPanel
        query={query}
        onChangeQuery={setQuery}
        specialty={specialty}
        onSelectSpecialty={setSpecialty}
        language={language}
        onSelectLanguage={setLanguage}
        offerType={offerType}
        onSelectOfferType={setOfferType}
        maxPriceInr={maxPriceInr}
        onSelectMaxPriceInr={setMaxPriceInr}
      />
      {hasDemoEntries ? (
        <View testID="coaches-demo-banner" style={styles.demoRow}>
          <DemoBadge visible label="Demo Sample Coaches" />
          <Text style={[TYPE.caption, styles.demoCopy, { color: palette.textSecondary }]}>
            Sample sandbox storefronts with transparent E-Commerce Rules 2020 disclosures.
          </Text>
        </View>
      ) : null}
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadMarketplace()} /> : null}
    </View>
  );

  const emptyNode =
    loading && displayedCoaches.length === 0 ? (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={palette.accentLimeText} />
      </View>
    ) : (
      <View testID="coaches-empty-state" style={styles.emptyWrap}>
        <EmptyState
          title={t("marketplace.emptyTitle")}
          description="Try adjusting filters or load sample coaches in sandbox mode to explore."
          actionLabel={hasActiveFilter ? "Reset Filters" : undefined}
          onAction={hasActiveFilter ? resetFilters : undefined}
        />
        <Banner
          tone="info"
          message="In development or sandbox environments, you can load demo verified coaches."
        />
        <VitalButton
          testID="coaches-seed-btn"
          label={t("marketplace.seedDemo")}
          variant="secondary"
          loading={seeding}
          icon={<Sprout size={16} color={palette.accentLimeText} />}
          onPress={() => void handleSeedDemo()}
        />
      </View>
    );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="coaches-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{t("marketplace.title")}</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Verified coaches · Revocable Coach Pass
          </Text>
        </View>
        <VitalButton
          testID="coaches-plans-link-btn"
          label="Plans"
          variant="secondary"
          compact
          icon={<CreditCard size={15} color={palette.accentLimeText} />}
          onPress={() => router.push("/plans")}
        />
      </View>

      <FlashList<CoachSummary>
        testID="coaches-flash-list"
        data={displayedCoaches}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
        ItemSeparatorComponent={CoachRowSeparator}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyNode}
        refreshControl={
          <RefreshControl
            refreshing={loading && displayedCoaches.length > 0}
            onRefresh={() => void loadMarketplace()}
            tintColor={palette.accentLimeText}
          />
        }
        renderItem={({ item }) => (
          <CoachCardItem
            coach={item}
            offers={offersByCoach.get(item.id) ?? []}
            onPress={() => router.push(`/coaches/${item.id}`)}
          />
        )}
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
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, paddingBottom: 40 },
  listHeader: { gap: SPACING.md, marginBottom: SPACING.md },
  separator: { height: SPACING.md },
  demoRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACING.xs },
  demoCopy: { flex: 1, minWidth: 180 },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
  emptyWrap: { gap: SPACING.md },
});
