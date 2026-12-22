import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, ExternalLink } from "lucide-react-native";
import {
  classifyReferenceCategory,
  filterScientificReferences,
  openReferencePrimarySource,
  type ReferenceCategory,
} from "@/src/components/account/scientificReferencesFilter";
import {
  Badge,
  Banner,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  IconButton,
  SearchBar,
  SecondaryButton,
  SkeletonGroup,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { type ScientificReferenceItem, vitalClient } from "@/src/lib/api";
import { formatReviewStatus } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

const FILTER_CHIPS: readonly { readonly id: ReferenceCategory; readonly labelKey: string }[] = [
  { id: "all", labelKey: "references.filterAll" },
  { id: "nutrition", labelKey: "references.filterNutrition" },
  { id: "training", labelKey: "references.filterTraining" },
  { id: "hydration", labelKey: "references.filterHydration" },
  { id: "screening", labelKey: "references.filterScreening" },
] as const;

export default function ScientificReferencesScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [items, setItems] = useState<readonly ScientificReferenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ReferenceCategory>("all");

  const loadRefs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.getScientificReferences();
      setItems(res.references);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load scientific references.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    vitalClient
      .getScientificReferences()
      .then((res) => {
        if (!active) return;
        setItems(res.references);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Could not load scientific references.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(
    () => filterScientificReferences(items, query, category),
    [items, query, category]
  );

  function handleBack(): void {
    if (typeof router.canGoBack === "function" && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/account-centre");
  }

  async function handleOpenSource(url: string): Promise<void> {
    setLinkNotice(null);
    try {
      const opened = await openReferencePrimarySource(url);
      if (!opened) {
        setLinkNotice(`Primary source URL unavailable on this device: ${url}`);
      }
    } catch {
      setLinkNotice(`Could not open browser for: ${url}`);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Back"
            icon={<ArrowLeft size={18} color={palette.textPrimary} />}
            onPress={handleBack}
          />
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" style={[TYPE.h1, { color: palette.textPrimary }]}>
              {i18n.t("references.title")}
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {i18n.t("references.subtitle")}
            </Text>
          </View>
        </View>

        <Banner tone="safety" message={i18n.t("references.safetyNotice")} />

        {linkNotice ? <Banner tone="warning" message={linkNotice} /> : null}
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadRefs()} /> : null}

        <SearchBar
          testID="references-search-input"
          value={query}
          onChangeText={setQuery}
          placeholder={i18n.t("references.searchPlaceholder")}
          accessibilityLabel={i18n.t("references.searchPlaceholder")}
        />

        <View style={styles.chipRow}>
          {FILTER_CHIPS.map((chip) => (
            <Chip
              key={chip.id}
              testID={`ref-filter-${chip.id}`}
              label={i18n.t(chip.labelKey)}
              selected={category === chip.id}
              onPress={() => setCategory(chip.id)}
            />
          ))}
        </View>

        {loading ? (
          <Card variant="standard">
            <SkeletonGroup lines={5} />
          </Card>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={i18n.t("references.emptyTitle")}
            description={i18n.t("references.emptyBody")}
            actionLabel={i18n.t("references.clearFilters")}
            onAction={() => {
              setQuery("");
              setCategory("all");
            }}
            accent="ai"
          />
        ) : (
          filtered.map((item) => {
            const statusTone = item.review_status === "approved" ? "success" : "warning";
            const catLabel = classifyReferenceCategory(item);
            return (
              <Card key={item.id} testID={`ref-card-${item.id}`} variant="standard" style={styles.refCard}>
                <View style={styles.badgeRow}>
                  <Badge
                    tone={statusTone}
                    label={formatReviewStatus(item.review_status)}
                  />
                  <Badge tone="neutral" label={`${item.org} · ${item.publication_year}`} />
                  <Badge tone="cyan" label={catLabel} />
                </View>

                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{item.title}</Text>

                <View style={styles.detailBlock}>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {i18n.t("references.mappedRule")}: {item.mapped_rule}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {i18n.t("references.intendedPopulation")}: {item.intended_population}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {i18n.t("references.evidenceLimitation")}: {item.evidence_limitation}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                    {i18n.t("references.lastVerified", {
                      date: item.last_verified_at,
                      version: item.version,
                      licence: item.licence,
                    })}
                  </Text>
                </View>

                <SecondaryButton
                  compact
                  label={i18n.t("references.openPrimarySource")}
                  icon={<ExternalLink size={15} color={palette.textPrimary} />}
                  onPress={() => void handleOpenSource(item.url)}
                />
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md, paddingBottom: SPACING.xxxl },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  headerCopy: { flex: 1, gap: 2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2 },
  refCard: { gap: SPACING.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  detailBlock: { gap: SPACING.xs },
});
