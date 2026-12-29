import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BadgeCheck, FileCheck2, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachPublicDetail } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CoachSellerDisclosureCardProps {
  readonly coach: CoachPublicDetail;
}

export function CoachSellerDisclosureCard({ coach }: CoachSellerDisclosureCardProps) {
  const { palette } = useTheme();
  const disc = coach.seller_disclosure;
  const panMasked =
    coach.pan_masked ??
    disc.pan_masked ??
    (coach.pan_last4 ? `XXXXXX${coach.pan_last4}` : null);
  const panVerified =
    coach.pan_verified ?? disc.pan_verified ?? coach.verification_status === "verified";
  const cityText = [disc.city ?? coach.city, disc.country || coach.country]
    .filter(Boolean)
    .join(", ");

  return (
    <VitalSurface testID="seller-disclosure-card" elevated style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <FileCheck2 size={18} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Seller Disclosure (E-Commerce Rules 2020)
          </Text>
        </View>
        <Badge
          testID="seller-pan-badge"
          tone={panVerified ? "success" : "warning"}
          label={panVerified ? "PAN Verified" : "PAN Pending"}
          icon={<BadgeCheck size={12} color={panVerified ? palette.successText : palette.warningText} />}
        />
      </View>

      <View style={styles.grid}>
        <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
          Seller Handle: <Text style={{ fontWeight: "600" }}>{disc.seller_handle}</Text>
        </Text>
        <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
          Legal Entity: <Text style={{ fontWeight: "600" }}>{disc.legal_name}</Text>
        </Text>
        {cityText ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Location: {cityText}
          </Text>
        ) : null}
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          PAN (Masked): {panMasked ?? "Verified on file (masked)"}
        </Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Grievance Officer: {disc.grievance_officer} ({disc.grievance_contact})
        </Text>
        {disc.grievance_address ? (
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            Office: {disc.grievance_address}
          </Text>
        ) : null}
      </View>

      <View style={[styles.pledgeBox, { backgroundColor: palette.surfaceMuted, borderColor: palette.borderSubtle }]}>
        <ShieldCheck size={16} color={palette.accentLimeText} />
        <Text style={[TYPE.caption, styles.pledgeText, { color: palette.textPrimary }]}>
          {disc.zero_supplements_pledge
            ? "Zero Supplements / Steroids Pledge · "
            : ""}
          {disc.scope_acknowledgement}
        </Text>
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.xs,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  grid: { gap: 4 },
  pledgeBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: SPACING.sm,
    borderRadius: 12,
    borderWidth: 1,
  },
  pledgeText: { flex: 1 },
});
