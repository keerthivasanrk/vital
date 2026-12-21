import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { AlertTriangle } from "lucide-react-native";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface AuthConsentNoticeProps {
  readonly dpdpConsent: boolean;
  readonly onToggleConsent: (next: boolean) => void;
}

export function AuthConsentNotice({ dpdpConsent, onToggleConsent }: AuthConsentNoticeProps) {
  const { palette } = useTheme();
  const switchColors = getSwitchColors(palette);

  return (
    <>
      <View
        style={[
          styles.screeningNotice,
          {
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.borderSubtle,
          },
        ]}
      >
        <AlertTriangle size={16} color={palette.warning} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
            Non-Diagnostic &amp; Specialized-Condition Notice
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            VITAL provides general wellness guidance for adults (18+) and is not medical advice or
            a diagnostic tool. Consult a clinician before using fitness/nutrition targets if you are
            pregnant, managing an eating-disorder risk, or following renal/medical dietary
            restrictions.
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => onToggleConsent(!dpdpConsent)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: dpdpConsent }}
        accessibilityLabel="Accept DPDP health-data processing consent"
        style={[
          styles.consentRow,
          {
            backgroundColor: palette.surfaceElevated,
            borderColor: dpdpConsent ? palette.accentLimeText : palette.borderSubtle,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
            DPDP Health-Data Consent (Required)
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            I explicitly consent to VITAL processing my measurements, meals, workouts, and private
            verification photos per the DPDP Act.
          </Text>
        </View>
        <Switch
          value={dpdpConsent}
          onValueChange={onToggleConsent}
          accessibilityLabel="DPDP health-data processing consent toggle"
          trackColor={switchColors.trackColor}
          thumbColor={switchColors.thumbColor}
          ios_backgroundColor={switchColors.ios_backgroundColor}
        />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  screeningNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
});
