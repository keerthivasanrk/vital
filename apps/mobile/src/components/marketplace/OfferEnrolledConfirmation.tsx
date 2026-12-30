import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { EnrollmentCheckoutResponse } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface OfferEnrolledConfirmationProps {
  readonly completed: EnrollmentCheckoutResponse;
  readonly onOpenConsentGrant: (enrollment: EnrollmentCheckoutResponse) => void;
  readonly onClose: () => void;
}

export function OfferEnrolledConfirmation({
  completed,
  onOpenConsentGrant,
  onClose,
}: OfferEnrolledConfirmationProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.section}>
      <VitalSurface elevated style={styles.confirmedBox}>
        <View style={styles.rowInline}>
          <CheckCircle2 size={18} color={palette.successText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>You are enrolled</Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Your health data stays private and unticked by default. Choose whether to grant Coach Pass
          access now or later.
        </Text>
        <Badge
          tone={completed.is_sandbox ? "warning" : "cyan"}
          label={
            completed.is_sandbox
              ? "Sandbox Checkout Settled"
              : `Order ${completed.checkout_descriptor.order_id}`
          }
        />
      </VitalSurface>
      <VitalButton
        testID="post-enroll-manage-consent-btn"
        label="Configure Coach Pass Consent"
        onPress={() => onOpenConsentGrant(completed)}
      />
      <VitalButton label="Done" variant="secondary" onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  confirmedBox: { gap: SPACING.sm },
  rowInline: { flexDirection: "row", alignItems: "center", gap: 8 },
});
