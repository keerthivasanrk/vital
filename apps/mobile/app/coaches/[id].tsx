import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { CoachEnrollmentsSection } from "@/src/components/marketplace/CoachEnrollmentsSection";
import { CoachOfferCard } from "@/src/components/marketplace/CoachOfferCard";
import { CoachProfileHeroCard } from "@/src/components/marketplace/CoachProfileHeroCard";
import { CoachReviewsSection } from "@/src/components/marketplace/CoachReviewsSection";
import { CoachSellerDisclosureCard } from "@/src/components/marketplace/CoachSellerDisclosureCard";
import { ConsentGrantSheet } from "@/src/components/marketplace/ConsentGrantSheet";
import { OfferPurchaseSheet } from "@/src/components/marketplace/OfferPurchaseSheet";
import { IconButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachPublicDetail,
  type ConsentGrantSummary,
  type EnrollmentCheckoutResponse,
  type MarketplaceEnrollment,
  type MarketplaceOffer,
  vitalClient,
} from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function CoachDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const coachId = typeof id === "string" ? id : "";
  const router = useRouter();
  const { palette } = useTheme();
  const [detail, setDetail] = useState<CoachPublicDetail | null>(null);
  const [enrollments, setEnrollments] = useState<readonly MarketplaceEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<MarketplaceOffer | null>(null);
  const [consentTarget, setConsentTarget] = useState<MarketplaceEnrollment | null>(null);

  const loadDetail = useCallback(async () => {
    if (!coachId) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const [coachRes, myEnrRes] = await Promise.all([
        vitalClient.getCoachDetail(coachId),
        vitalClient.listMyEnrollments(),
      ]);
      setDetail(coachRes);
      setEnrollments(myEnrRes.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load coach storefront.");
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useFocusEffect(
    useCallback(() => {
      void loadDetail();
    }, [loadDetail])
  );

  const coachEnrollments = useMemo(
    () =>
      enrollments.filter(
        (enr) =>
          detail &&
          enr.coach_id === detail.id &&
          (enr.status === "active" || enr.status === "completed")
      ),
    [detail, enrollments]
  );

  async function handleEnrolled(res: EnrollmentCheckoutResponse): Promise<void> {
    setEnrollments((prev) => [res, ...prev.filter((item) => item.id !== res.id)]);
    await loadDetail();
  }

  async function handleConsentUpdated(grant: ConsentGrantSummary): Promise<void> {
    setEnrollments((prev) =>
      prev.map((enr) =>
        enr.id === grant.enrollment_id || enr.consent_grant?.id === grant.id
          ? { ...enr, consent_grant: grant }
          : enr
      )
    );
    await loadDetail();
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="coach-detail-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]} numberOfLines={1}>
            {detail?.display_name ?? "Coach Storefront"}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {detail?.seller_disclosure.seller_handle ?? "Verified storefront"}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadDetail()} /> : null}

        {loading && !detail ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : detail ? (
          <>
            <CoachProfileHeroCard detail={detail} />
            <CoachSellerDisclosureCard coach={detail} />
            <CoachEnrollmentsSection
              enrollments={coachEnrollments}
              onManageConsent={setConsentTarget}
              onReviewSubmitted={loadDetail}
            />

            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Coaching Offers</Text>
            {detail.offers.length === 0 ? (
              <EmptyState
                title="No active offers yet"
                description="This verified coach is not listing open offers right now."
              />
            ) : (
              detail.offers.map((offer) => (
                <CoachOfferCard key={offer.id} offer={offer} onSelectEnroll={setSelectedOffer} />
              ))
            )}

            <CoachReviewsSection reviews={detail.reviews} />
          </>
        ) : null}
      </ScrollView>

      <OfferPurchaseSheet
        visible={Boolean(selectedOffer)}
        offer={selectedOffer}
        coachDisplayName={detail?.display_name ?? "Coach"}
        onClose={() => setSelectedOffer(null)}
        onEnrolled={handleEnrolled}
        onOpenConsentGrant={(enr) => {
          setSelectedOffer(null);
          setConsentTarget(enr);
        }}
      />

      <ConsentGrantSheet
        visible={Boolean(consentTarget)}
        enrollment={consentTarget}
        onClose={() => setConsentTarget(null)}
        onUpdated={handleConsentUpdated}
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
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
