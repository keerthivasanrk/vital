import React from "react";
import { Text } from "react-native";
import { Briefcase, CreditCard, Users } from "lucide-react-native";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatSubscriptionPlan } from "@/src/lib/copy";
import { TYPE } from "@/src/theme/tokens";

export interface AccountMarketplaceSectionProps {
  readonly subPlan: string;
  readonly onOpenPlans: () => void;
  readonly onOpenCoaches: () => void;
  readonly onOpenCoachHub: () => void;
}

export function AccountMarketplaceSection({
  subPlan,
  onOpenPlans,
  onOpenCoaches,
  onOpenCoachHub,
}: AccountMarketplaceSectionProps) {
  const { palette } = useTheme();

  return (
    <>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        MEMBERSHIP &amp; COACHING
      </Text>
      <VitalSurface>
        <SettingsRow
          testID="account-plans-row"
          title="Membership & Plans"
          subtitle="Core health tracking stays free · Optional convenience tiers"
          icon={<CreditCard size={18} color={palette.accentLimeText} />}
          valueText={formatSubscriptionPlan(subPlan)}
          onPress={onOpenPlans}
        />
        <SettingsRow
          testID="account-coaches-row"
          title="Coach Marketplace"
          subtitle="Verified human coaches with revocable Coach Pass consent"
          icon={<Users size={18} color={palette.accentCyan} />}
          valueText="Browse"
          onPress={onOpenCoaches}
        />
        <SettingsRow
          testID="account-coach-hub-row"
          title="Coach Hub"
          subtitle="Apply as a coach, publish offers, and view consented notes"
          icon={<Briefcase size={18} color={palette.accentAIText} />}
          valueText="Open"
          onPress={onOpenCoachHub}
        />
      </VitalSurface>
    </>
  );
}
