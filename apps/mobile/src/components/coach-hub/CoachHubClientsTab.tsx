import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Lock, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachHubClientItem } from "@/src/lib/api";
import { formatConsentScope, formatEnrollmentStatus } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CoachHubClientsTabProps {
  readonly isVerified: boolean;
  readonly clients: readonly CoachHubClientItem[];
  readonly onGoToKyc: () => void;
  readonly onSelectClient: (client: CoachHubClientItem) => void;
}

export function CoachHubClientsTab({
  isVerified,
  clients,
  onGoToKyc,
  onSelectClient,
}: CoachHubClientsTabProps) {
  const { palette } = useTheme();

  if (!isVerified) {
    return (
      <EmptyState
        testID="coach-hub-unverified-clients"
        title="Verification required for client workspace"
        description="Submit your Coach KYC disclosures and credentials under KYC & Offers to unlock enrolled client check-ins."
        actionLabel="Go to KYC & Offers"
        onAction={onGoToKyc}
      />
    );
  }

  if (clients.length === 0) {
    return (
      <EmptyState
        testID="coach-hub-no-clients"
        title="No enrolled clients yet"
        description="Publish an offer in KYC & Offers so members can enroll and configure their Coach Pass consent."
        actionLabel="Manage KYC & Offers"
        onAction={onGoToKyc}
      />
    );
  }

  return (
    <View testID="coach-hub-clients-list" style={styles.stack}>
      <Banner
        tone="info"
        icon={<ShieldCheck size={16} color={palette.info} />}
        message="Client metrics remain hidden unless the client has granted active Coach Pass scopes."
      />
      {clients.map((client) => {
        const consented = client.consent_granted && client.granted_scopes.length > 0;
        return (
          <Pressable
            key={client.enrollment_id}
            testID={`coach-hub-client-${client.enrollment_id}`}
            accessibilityRole="button"
            accessibilityLabel={`Open workspace for ${client.client_display_name}`}
            onPress={() => onSelectClient(client)}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <VitalSurface elevated style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.nameBlock}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {client.client_display_name}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {client.offer_title ?? "Coaching Plan"} ·{" "}
                    {formatEnrollmentStatus(client.enrollment_status)}
                  </Text>
                </View>
                <ChevronRight size={18} color={palette.textMuted} />
              </View>

              {consented ? (
                <View style={styles.scopeRow}>
                  <Badge tone="lime" label="Sharing Active" />
                  {client.granted_scopes.map((scope) => (
                    <Badge key={scope} tone="neutral" label={formatConsentScope(scope)} />
                  ))}
                </View>
              ) : (
                <View style={styles.ungrantedRow}>
                  <Lock size={14} color={palette.warningText} />
                  <Text style={[TYPE.caption, { color: palette.warningText }]}>
                    Awaiting client Coach Pass consent
                  </Text>
                </View>
              )}
            </VitalSurface>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.sm },
  card: { gap: SPACING.xs + 2, minHeight: 44 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nameBlock: { flex: 1, gap: 2 },
  scopeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ungrantedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
});
