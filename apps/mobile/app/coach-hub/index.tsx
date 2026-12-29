import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, Plus } from "lucide-react-native";
import { CoachClientWorkspaceModal } from "@/src/components/coach-hub/CoachClientWorkspaceModal";
import { CoachEarningsCard } from "@/src/components/coach-hub/CoachEarningsCard";
import { CoachHubClientsTab } from "@/src/components/coach-hub/CoachHubClientsTab";
import { CoachHubOfferLauncher } from "@/src/components/coach-hub/CoachHubOfferLauncher";
import { CoachKycApplyPanel } from "@/src/components/coach-hub/CoachKycApplyPanel";
import { CoachOfferPublisherModal } from "@/src/components/coach-hub/CoachOfferPublisherModal";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachEarningsResponse,
  type CoachHubClientItem,
  type CoachPrivateProfile,
  type MarketplaceOffer,
  isVitalApiError,
  vitalClient,
} from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

type CoachHubTab = "clients" | "kyc" | "earnings";

const TABS: readonly { readonly id: CoachHubTab; readonly label: string }[] = [
  { id: "clients", label: "Clients" },
  { id: "kyc", label: "KYC & Offers" },
  { id: "earnings", label: "Earnings" },
];

export default function CoachHubScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [tab, setTab] = useState<CoachHubTab>("clients");
  const [profile, setProfile] = useState<CoachPrivateProfile | null>(null);
  const [clients, setClients] = useState<readonly CoachHubClientItem[]>([]);
  const [earnings, setEarnings] = useState<CoachEarningsResponse | null>(null);
  const [publishedOffers, setPublishedOffers] = useState<readonly MarketplaceOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<CoachHubClientItem | null>(null);
  const [publisherOpen, setPublisherOpen] = useState(false);

  const loadHub = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let myApp: CoachPrivateProfile | null = null;
      try {
        myApp = await vitalClient.getMyCoachApplication();
      } catch (err) {
        if (isVitalApiError(err) && err.status === 404) {
          myApp = null;
        } else {
          throw err;
        }
      }
      setProfile(myApp);
      if (myApp?.verification_status === "verified") {
        const [clientsRes, earningsRes] = await Promise.all([
          vitalClient.listCoachHubClients(),
          vitalClient.getCoachEarnings(),
        ]);
        setClients(clientsRes.clients);
        setEarnings(earningsRes);
      } else {
        setClients([]);
        setEarnings(null);
        if (!myApp) setTab("kyc");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Coach Hub.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHub();
    }, [loadHub])
  );

  const isVerified = profile?.verification_status === "verified";

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="coach-hub-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Verified Coach Hub</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            KYC disclosures, offers, consented notes &amp; payouts
          </Text>
        </View>
        {isVerified ? (
          <VitalButton
            testID="coach-hub-header-publish-btn"
            label="Offer"
            compact
            icon={<Plus size={15} color={palette.accentLimeInk} />}
            onPress={() => setPublisherOpen(true)}
          />
        ) : null}
      </View>

      <View style={styles.tabRow}>
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              testID={`coach-hub-tab-${item.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.id)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? palette.accentLime : palette.surfaceElevated,
                  borderColor: active ? palette.accentLime : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.callout,
                  { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadHub()} /> : null}
        {statusMsg ? <Banner tone="info" message={statusMsg} /> : null}

        {loading && !profile && clients.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : tab === "clients" ? (
          <CoachHubClientsTab
            isVerified={isVerified}
            clients={clients}
            onGoToKyc={() => setTab("kyc")}
            onSelectClient={setSelectedClient}
          />
        ) : tab === "kyc" ? (
          <View style={styles.stack}>
            {isVerified && profile ? (
              <CoachHubOfferLauncher
                coachId={profile.id}
                publishedOffers={publishedOffers}
                onOpenPublisher={() => setPublisherOpen(true)}
                onOpenStorefront={(cid) => router.push(`/coaches/${cid}`)}
              />
            ) : null}

            <CoachKycApplyPanel
              key={profile ? `${profile.id}:${profile.updated_at}` : "new"}
              profile={profile}
              onApplied={(updated) => setProfile(updated)}
              onCredentialUploaded={(cred) =>
                setProfile((prev) =>
                  prev
                    ? {
                        ...prev,
                        credentials: [cred, ...prev.credentials.filter((c) => c.id !== cred.id)],
                      }
                    : prev
                )
              }
            />
          </View>
        ) : earnings ? (
          <CoachEarningsCard earnings={earnings} />
        ) : (
          <EmptyState
            testID="coach-hub-earnings-empty"
            title="Earnings & GST invoices pending verification"
            description="Once verified and clients enroll, your net payout and India tax withholding summary appear here."
            actionLabel="Open KYC & Offers"
            onAction={() => setTab("kyc")}
          />
        )}
      </ScrollView>

      <CoachClientWorkspaceModal
        visible={Boolean(selectedClient)}
        client={selectedClient}
        onClose={() => setSelectedClient(null)}
        onProgramPushed={(res) => setStatusMsg(`Program pushed (${res.outbox_event_type}).`)}
      />

      <CoachOfferPublisherModal
        visible={publisherOpen}
        onClose={() => setPublisherOpen(false)}
        onPublished={(offer) => {
          setPublishedOffers((prev) => [offer, ...prev]);
          setStatusMsg(`Published offer: ${offer.title}`);
        }}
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
  tabRow: { flexDirection: "row", gap: SPACING.sm, paddingHorizontal: SPACING.xl, paddingBottom: SPACING.sm },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.sm,
  },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.xs, gap: SPACING.md, paddingBottom: 40 },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
  stack: { gap: SPACING.md },
});
