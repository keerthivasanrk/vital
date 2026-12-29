import React from "react";
import { StyleSheet, View } from "react-native";
import { Badge } from "@/src/components/ui/Badge";
import { formatBillingRail } from "@/src/lib/copy";

export interface BillingRailBadgeProps {
  readonly rail: string;
  readonly isSandbox?: boolean;
  readonly testID?: string;
}

export function BillingRailBadge({
  rail,
  isSandbox = false,
  testID,
}: BillingRailBadgeProps) {
  const tone = rail.includes("razorpay") ? "cyan" : "ai";
  return (
    <View testID={testID} style={styles.row}>
      <Badge tone={tone} label={formatBillingRail(rail)} />
      {isSandbox ? <Badge tone="warning" label="Sandbox Rail" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
});
