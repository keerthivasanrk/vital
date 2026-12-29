import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Lock } from "lucide-react-native";
import { CoachReviewFormCard } from "@/src/components/marketplace/CoachReviewFormCard";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MarketplaceEnrollment } from "@/src/lib/api";
import {
  formatConsentGrantStatus,
  formatConsentScope,
  formatEnrollmentStatus,
} from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CoachEnrollmentsSectionProps {
  readonly enrollments: readonly MarketplaceEnrollment[];
  readonly onManageConsent: (enrollment: MarketplaceEnrollment) => void;
  readonly onReviewSubmitted: () => Promise<void> | void;
}

export function CoachEnrollmentsSection({
  enrollments,
  onManageConsent,
  onReviewSubmitted,
}: CoachEnrollmentsSectionProps) {
  const { palette } = useTheme();
  if (enrollments.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {enrollments.map((enr) => {
        const grant = enr.consent_grant;
        const sharingText = grant?.granted
          ? `Sharing: ${grant.scopes.map(formatConsentScope).join(", ")}`
          : "Private (all Coach Pass scopes unticked)";
        return (
          <View key={enr.id} style={styles.group}>
            <VitalSurface testID={`active-enrollment-${enr.id}`} elevated style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {enr.offer_title ?? "Active Enrollment"}
                </Text>
                <Badge tone="lime" label={formatEnrollmentStatus(enr.status)} />
              </View>
              <View style={styles.iconRow}>
                <Lock size={14} color={palette.accentCyan} />
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatConsentGrantStatus(grant?.status ?? "inactive")} · {sharingText}
                </Text>
              </View>
              <VitalButton
                testID={`manage-consent-btn-${enr.id}`}
                label="Manage Consent"
                variant="secondary"
                compact
                onPress={() => onManageConsent(enr)}
              />
            </VitalSurface>
            <CoachReviewFormCard enrollmentId={enr.id} onSubmitted={onReviewSubmitted} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.md },
  group: { gap: SPACING.sm },
  card: { gap: SPACING.sm },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
});
