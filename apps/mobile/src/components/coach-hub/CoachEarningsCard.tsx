import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { IndianRupee, ReceiptText } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachEarningsResponse } from "@/src/lib/api";
import { formatInvoiceStatus, formatPayoutStatus } from "@/src/lib/copy";
import { formatInrFromPaise, formatNumber } from "@/src/lib/format";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachEarningsCardProps {
  readonly earnings: CoachEarningsResponse;
}

export function CoachEarningsCard({ earnings }: CoachEarningsCardProps) {
  const { palette } = useTheme();
  const s = earnings.summary;
  const panMask = earnings.pan_last4 ? `XXXXXX${earnings.pan_last4}` : "PAN not submitted";

  const rows: readonly { readonly label: string; readonly amountPaise: number; readonly highlight?: boolean }[] = [
    { label: "Gross Enrollments", amountPaise: s.gross_amount_paise },
    { label: "Platform fee 15%", amountPaise: -s.platform_commission_paise },
    { label: "GST 18% on fee", amountPaise: -s.gst_on_commission_paise },
    { label: "GST TCS Sec 52 0.50%", amountPaise: -s.gst_tcs_paise },
    { label: "TDS Sec 194-O (0.10%/5.00%)", amountPaise: -s.tds_194o_paise },
    { label: "Net Coach Earnings", amountPaise: s.net_earnings_paise, highlight: true },
  ];

  return (
    <View testID="coach-earnings-card" style={styles.stack}>
      <Banner
        testID="coach-earnings-tax-notice"
        tone="warning"
        title="Pending CA & Legal Counsel verification"
        message={`${earnings.ca_verification_notice} India tax withholding rates: Platform fee 15%, GST 18% on fee, GST TCS Sec 52 0.50%, TDS Sec 194-O 0.10%/5.00%.`}
      />

      <VitalSurface elevated style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <IndianRupee size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Earnings Statement</Text>
          </View>
          <Badge
            tone={earnings.pan_verified ? "success" : "warning"}
            label={earnings.pan_verified ? `PAN Verified (${panMask})` : `PAN Unverified (5.00% TDS)`}
          />
        </View>

        <View style={styles.ledger}>
          {rows.map((row) => (
            <View
              key={row.label}
              style={[
                styles.rowBetween,
                row.highlight ? [styles.totalRow, { borderTopColor: palette.divider }] : undefined,
              ]}
            >
              <Text
                style={[
                  row.highlight ? TYPE.bodyStrong : TYPE.secondary,
                  { color: row.highlight ? palette.textPrimary : palette.textSecondary },
                ]}
              >
                {row.label}
              </Text>
              <Text
                style={[
                  row.highlight ? TYPE.h3 : TYPE.secondary,
                  TABULAR_NUMS,
                  { color: row.highlight ? palette.accentLimeText : palette.textPrimary },
                ]}
              >
                {formatInrFromPaise(row.amountPaise, { showDecimals: true })}
              </Text>
            </View>
          ))}
        </View>

        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
          Pending (T+7 schedule): {formatInrFromPaise(s.pending_payout_paise, { showDecimals: true })} ·
          Settled: {formatInrFromPaise(s.settled_payout_paise, { showDecimals: true })}
        </Text>
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          T+7 settlement schedule · Payouts {earnings.payouts_enabled ? "enabled" : "paused"} ·{" "}
          {formatNumber(s.payout_count)} payout(s) · {formatNumber(s.invoice_count)} invoice(s)
        </Text>
      </VitalSurface>

      {earnings.payouts.length > 0 ? (
        <VitalSurface style={styles.card}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Payout Schedule (T+7)</Text>
          {earnings.payouts.map((p) => (
            <View key={p.id} style={[styles.itemRow, { borderTopColor: palette.divider }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
                  {formatInrFromPaise(p.net_payout_paise, { showDecimals: true })}
                </Text>
                <Badge
                  tone={p.status === "settled" ? "success" : "neutral"}
                  label={formatPayoutStatus(p.status)}
                />
              </View>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                Eligible: {p.eligible_at ? formatLocalDate(p.eligible_at) : "T+7"}
                {p.settled_at ? ` · Settled: ${formatLocalDate(p.settled_at)}` : ""}
              </Text>
            </View>
          ))}
        </VitalSurface>
      ) : null}

      {earnings.invoices.length > 0 ? (
        <VitalSurface style={styles.card}>
          <View style={styles.titleRow}>
            <ReceiptText size={16} color={palette.accentCyan} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>GST Invoices</Text>
          </View>
          {earnings.invoices.map((inv) => (
            <View key={inv.id} style={[styles.itemRow, { borderTopColor: palette.divider }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
                  {inv.invoice_number}
                </Text>
                <Badge tone="neutral" label={formatInvoiceStatus(inv.status)} />
              </View>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatInrFromPaise(inv.total_paise, { showDecimals: true })} ·{" "}
                {formatLocalDate(inv.issued_at)}
              </Text>
            </View>
          ))}
        </VitalSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  card: { gap: SPACING.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  ledger: { gap: 6 },
  totalRow: { borderTopWidth: 1, paddingTop: SPACING.xs, marginTop: 2 },
  itemRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACING.xs, gap: 2 },
});
