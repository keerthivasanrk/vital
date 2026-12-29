import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ConsentRecord } from "@/src/lib/api";
import {
  DPDP_CONSENT_ORDER,
  formatDpdpConsentDescription,
  formatDpdpConsentTitle,
} from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { formatLocalDate, formatLocalTime } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

export function normalizeDpdpConsents(
  records: readonly ConsentRecord[]
): readonly ConsentRecord[] {
  const byType = new Map<string, ConsentRecord>();
  for (const row of records) {
    byType.set(row.consent_type, row);
  }
  const ordered: ConsentRecord[] = DPDP_CONSENT_ORDER.map((ctype) => {
    const existing = byType.get(ctype);
    if (existing) {
      return {
        ...existing,
        required: existing.required ?? ctype === "health_data_processing",
      };
    }
    return {
      consent_type: ctype,
      policy_version: "2025.1",
      granted: false,
      required: ctype === "health_data_processing",
      granted_at: null,
      revoked_at: null,
    };
  });
  for (const row of records) {
    if (!DPDP_CONSENT_ORDER.includes(row.consent_type as (typeof DPDP_CONSENT_ORDER)[number])) {
      ordered.push(row);
    }
  }
  return ordered;
}

function formatConsentTimestamp(item: ConsentRecord): string {
  if (item.granted && item.granted_at) {
    return `Granted ${formatLocalDate(item.granted_at)} · ${formatLocalTime(item.granted_at)}`;
  }
  if (!item.granted && item.revoked_at) {
    return `Withdrawn ${formatLocalDate(item.revoked_at)} · ${formatLocalTime(item.revoked_at)}`;
  }
  return "Unticked by default — not shared";
}

interface ConsentLedgerCardsProps {
  readonly consents: readonly ConsentRecord[];
  readonly updatingType: string | null;
  readonly onToggleConsent: (consentType: string, granted: boolean) => void;
}

export function ConsentLedgerCards({
  consents,
  updatingType,
  onToggleConsent,
}: ConsentLedgerCardsProps) {
  const { palette } = useTheme();
  const normalized = normalizeDpdpConsents(consents);

  return (
    <View style={styles.section} testID="dpdp-consents-section">
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <ShieldCheck size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {i18n.t("privacyLedger.consentsTitle")}
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          {i18n.t("privacyLedger.consentsSubtitle")}
        </Text>
      </View>

      {normalized.map((item) => {
        const isCore = Boolean(item.required || item.consent_type === "health_data_processing");
        const stateLabel = item.granted
          ? "Active"
          : item.revoked_at
            ? "Withdrawn"
            : "Unticked";
        const stateTone = item.granted ? "success" : "neutral";
        const timestampLine = formatConsentTimestamp(item);

        return (
          <VitalSurface
            key={item.consent_type}
            testID={`consent-card-${item.consent_type}`}
            style={styles.card}
          >
            <View style={styles.topRow}>
              <Text style={[TYPE.bodyStrong, styles.titleText, { color: palette.textPrimary }]}>
                {formatDpdpConsentTitle(item.consent_type)}
              </Text>
              <View style={styles.badges}>
                <Badge
                  tone={isCore ? "lime" : "neutral"}
                  label={
                    isCore
                      ? i18n.t("privacyLedger.requiredBadge")
                      : i18n.t("privacyLedger.optionalBadge")
                  }
                />
                <Badge
                  testID={`consent-state-${item.consent_type}`}
                  tone={stateTone}
                  label={stateLabel}
                />
              </View>
            </View>

            <Text style={[TYPE.caption, { color: palette.accentCyan }]}>
              Policy v{item.policy_version} · {timestampLine}
            </Text>

            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {formatDpdpConsentDescription(item.consent_type)}
            </Text>

            {item.consent_type === "health_data_processing" && !item.granted ? (
              <Banner
                tone="info"
                message="Health data processing is paused. You can still export or erase your data anytime, or re-enable consent below."
              />
            ) : null}

            <Toggle
              testID={`consent-toggle-${item.consent_type}`}
              label={item.granted ? "Granted — tap to withdraw" : "Tap to grant consent"}
              accessibilityLabel={`${formatDpdpConsentTitle(item.consent_type)} consent`}
              value={item.granted}
              loading={updatingType === item.consent_type}
              onValueChange={(next) => onToggleConsent(item.consent_type, next)}
            />
          </VitalSurface>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  headerBlock: { gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  card: { gap: SPACING.sm },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
  titleText: { flex: 1, minWidth: 180 },
  badges: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, flexWrap: "wrap" },
});
