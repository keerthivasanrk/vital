import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, BadgeCheck, Star } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachPublicDetail } from "@/src/lib/api";
import {
  formatCoachLanguage,
  formatCoachSpecialty,
  formatCoachVerification,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CoachProfileHeroCardProps {
  readonly detail: CoachPublicDetail;
}

export function CoachProfileHeroCard({ detail }: CoachProfileHeroCardProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface style={styles.section}>
        <View style={styles.badgeRow}>
          <Badge
            tone="success"
            label={formatCoachVerification(detail.verification_status)}
            icon={<BadgeCheck size={12} color={palette.successText} />}
          />
          {detail.is_demo ? (
            <DemoBadge visible label={detail.demo_badge ?? "Demo Sample Coach"} />
          ) : null}
          <Badge
            tone="lime"
            label={`${detail.avg_rating.toFixed(1)} (${formatNumber(detail.review_count)} reviews)`}
            icon={<Star size={12} color={palette.accentLimeText} fill={palette.accentLimeText} />}
          />
        </View>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{detail.headline}</Text>
        {detail.bio ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{detail.bio}</Text>
        ) : null}
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Languages: {detail.languages.map(formatCoachLanguage).join(" · ")} · Specialties:{" "}
          {detail.specialties.map(formatCoachSpecialty).join(", ")}
        </Text>
      </VitalSurface>

      {detail.verified_credentials.length > 0 ? (
        <VitalSurface style={styles.section}>
          <View style={styles.iconRow}>
            <Award size={16} color={palette.accentAI} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Verified Credentials</Text>
          </View>
          {detail.verified_credentials.map((cred) => (
            <View key={cred.id} style={styles.credRow}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{cred.title}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {cred.issuer}
                {cred.issued_year ? ` · ${formatNumber(cred.issued_year)}` : ""}
              </Text>
            </View>
          ))}
        </VitalSurface>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  credRow: { gap: 2, paddingTop: 4 },
});
