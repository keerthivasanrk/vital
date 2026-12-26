import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { BookOpen, PhoneCall, ShieldAlert } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachRichCard, CoachSafetyEscalation } from "@/src/lib/api";
import { formatSafetyCategory } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

type SafetyRichCard = Extract<CoachRichCard, { readonly card_type: "SafetyCard" }>;

export interface VitaSafetyCardProps {
  readonly card?: SafetyRichCard;
  readonly safetyEscalation?: CoachSafetyEscalation | null;
  readonly onOpenReferences?: () => void;
}

export function VitaSafetyCard({
  card,
  safetyEscalation,
  onOpenReferences,
}: VitaSafetyCardProps) {
  const { palette } = useTheme();
  const category = card?.category ?? safetyEscalation?.category ?? "clinical_manual_escalation";
  const conservative = Boolean(
    card?.conservative_activated ?? safetyEscalation?.conservative_activated
  );
  const helplineShown = Boolean(
    card?.helpline ||
      (card?.tele_manas_numbers && card.tele_manas_numbers.length > 0) ||
      safetyEscalation?.helpline_shown
  );
  const numbers =
    card?.tele_manas_numbers && card.tele_manas_numbers.length > 0
      ? card.tele_manas_numbers
      : ["14416", "1-800-891-4416"];
  const emergency = card?.emergency_number ?? (category === "self_harm_crisis" ? "112" : null);
  const showRefButton = Boolean(card?.medical_link && onOpenReferences);

  function handleCallHelpline(): void {
    void Linking.openURL("tel:14416").catch(() => {});
  }

  return (
    <VitalSurface
      elevated
      testID="vita-safety-card"
      style={[
        styles.card,
        {
          borderColor: palette.accentAI,
          backgroundColor: palette.surfaceElevated,
        },
      ]}
    >
      <View style={styles.badgeRow}>
        <Badge
          tone="ai"
          label={formatSafetyCategory(category)}
          icon={<ShieldAlert size={13} color={palette.accentAIText} />}
        />
        {conservative ? (
          <Badge tone="warning" label="Conservative Mode Active" testID="vita-conservative-badge" />
        ) : null}
      </View>

      {helplineShown ? (
        <View
          style={[
            styles.helplineBox,
            { backgroundColor: palette.surface, borderColor: palette.borderSubtle },
          ]}
        >
          <View style={styles.helplineHeader}>
            <PhoneCall size={16} color={palette.accentAIText} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
              {i18n.t("vita.helplineTitle")}
            </Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
            Toll-free 24/7 support: {numbers.join(" · ")}
          </Text>
          {emergency ? (
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Local emergency services: {emergency}
            </Text>
          ) : null}
          <SecondaryButton
            compact
            testID="vita-call-tele-manas-btn"
            label={`Call Tele-MANAS ${numbers[0]}`}
            icon={<PhoneCall size={15} color={palette.textPrimary} />}
            onPress={handleCallHelpline}
          />
        </View>
      ) : null}

      {showRefButton && onOpenReferences ? (
        <SecondaryButton
          compact
          testID="vita-safety-refs-btn"
          label={i18n.t("vita.viewReferences")}
          icon={<BookOpen size={15} color={palette.textPrimary} />}
          onPress={onOpenReferences}
        />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: RADII.md, gap: SPACING.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2 },
  helplineBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  helplineHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
});
