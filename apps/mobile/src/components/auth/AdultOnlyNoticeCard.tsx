import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldAlert } from "lucide-react-native";
import { Banner, Card, PrimaryButton, SecondaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface AdultOnlyNoticeCardProps {
  readonly dob: string;
  readonly onEditDob: () => void;
  readonly onBack: () => void;
}

export function AdultOnlyNoticeCard({
  dob,
  onEditDob,
  onBack,
}: AdultOnlyNoticeCardProps) {
  const { palette } = useTheme();

  return (
    <Card testID="adult-only-notice-card" variant="hero" domain="vita" style={styles.card}>
      <View style={styles.headerRow}>
        <ShieldAlert size={24} color={palette.accentAIText} />
        <Text accessibilityRole="header" style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
          VITAL is designed for adults 18+
        </Text>
      </View>

      <Text style={[TYPE.body, { color: palette.textSecondary }]}>
        Based on the date of birth entered ({dob}), you are currently under 18. VITAL&apos;s
        deterministic calorie, macro, and adult BMI/WHtR guidance (WHO, ACSM, ICMR-NIN 2024, ISSN)
        are calibrated exclusively for adults aged 18 and older.
      </Text>

      <Banner
        tone="info"
        message="No account or personal health measurements were created or stored. You can return to Sample Day anytime or update a typo in your date of birth."
      />

      <View style={styles.actions}>
        <PrimaryButton
          testID="age-gate-edit-dob-btn"
          label="Edit Date of Birth"
          onPress={onEditDob}
          style={styles.actionBtn}
        />
        <SecondaryButton
          testID="age-gate-back-btn"
          label="Back"
          onPress={onBack}
          style={styles.actionBtn}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  actionBtn: {
    flexGrow: 1,
    minWidth: 140,
  },
});
