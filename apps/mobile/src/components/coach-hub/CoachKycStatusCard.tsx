import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BadgeCheck, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachPrivateProfile } from "@/src/lib/api";
import { formatCoachVerification } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

function getStatusTone(status: string): "success" | "warning" | "error" | "neutral" {
  if (status === "verified") return "success";
  if (status === "rejected" || status === "suspended") return "error";
  if (status === "pending") return "warning";
  return "neutral";
}

export interface CoachKycStatusCardProps {
  readonly profile: CoachPrivateProfile;
}

export function CoachKycStatusCard({ profile }: CoachKycStatusCardProps) {
  const { palette } = useTheme();
  const maskedPan =
    profile.pan_masked ??
    profile.seller_disclosure.pan_masked ??
    (profile.pan_last4 ? `XXXXXX${profile.pan_last4}` : null);

  return (
    <VitalSurface testID="coach-kyc-status-card" elevated style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.titleRow}>
          <ShieldCheck size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Coach KYC Status</Text>
        </View>
        <Badge
          testID="coach-kyc-status-badge"
          tone={getStatusTone(profile.verification_status)}
          label={formatCoachVerification(profile.verification_status)}
          icon={<BadgeCheck size={12} color={palette.textPrimary} />}
        />
      </View>

      <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
        {profile.seller_disclosure.seller_handle} · {profile.legal_name ?? profile.display_name}
      </Text>

      <View style={styles.rowBetween}>
        <Text testID="coach-kyc-pan-masked" style={[TYPE.caption, { color: palette.textSecondary }]}>
          Masked PAN: {maskedPan ?? "Not submitted (optional)"}
        </Text>
        <Badge
          tone={profile.pan_verified ? "success" : "neutral"}
          label={profile.pan_verified ? "PAN Verified" : "PAN Pending"}
        />
      </View>

      <Text style={[TYPE.caption, { color: palette.textMuted }]}>
        Grievance contact: {profile.seller_disclosure.grievance_contact}
      </Text>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
