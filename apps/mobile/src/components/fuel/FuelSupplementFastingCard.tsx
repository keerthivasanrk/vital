import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import { Badge, type BadgeTone } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SupplementFastingListResponse, SupplementFastingLogItem } from "@/src/lib/api";
import { formatFastingMode, formatSupplementEntryKind } from "@/src/lib/copy";
import { formatCalories, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelSupplementFastingCardProps {
  readonly data: SupplementFastingListResponse | null;
  readonly noNumbersMode: boolean;
  readonly onOpenSheet: () => void;
}

function kindTone(kind: string): BadgeTone {
  if (kind === "fasting") return "ai";
  if (kind === "alcohol") return "info";
  return "cyan";
}

function formatEntryTitle(item: SupplementFastingLogItem): string {
  if (item.entry_kind === "fasting") {
    return formatFastingMode(item.name);
  }
  return item.name;
}

export function FuelSupplementFastingCard({
  data,
  noNumbersMode,
  onOpenSheet,
}: FuelSupplementFastingCardProps) {
  const { palette } = useTheme();
  const items = data?.items ?? [];

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
          {i18n.t("fuel.fastingSupplementsTitle")}
        </Text>
        <VitalButton
          testID="open-supp-fasting-btn"
          compact
          label="Log Entry"
          icon={<Plus size={15} color={palette.accentLimeInk} />}
          onPress={onOpenSheet}
        />
      </View>

      <View style={styles.pillRow}>
        {data?.fasting_today ? <Badge tone="ai" label="Fasting Day Active" /> : null}
        {data?.has_tul_warnings ? (
          <Badge tone="warning" label={i18n.t("fuel.tulCaution")} />
        ) : null}
      </View>

      {items.length === 0 ? (
        <EmptyState
          title="No supplement, fasting, or alcohol logs yet"
          description="Track micronutrient supplements with upper-limit safety checks, cultural fasting days, or neutral hydration notes."
          actionLabel="Log Entry"
          onAction={onOpenSheet}
          accent="ai"
        />
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            testID={`supp-fasting-item-${item.id}`}
            style={[styles.entryCard, { backgroundColor: palette.surfaceElevated }]}
          >
            <View style={styles.headerRow}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {formatEntryTitle(item)}
              </Text>
              <Badge
                tone={kindTone(item.entry_kind)}
                label={formatSupplementEntryKind(item.entry_kind)}
              />
            </View>

            {item.entry_kind === "supplement" && item.dose_value !== null ? (
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                Dose: {formatNumber(item.dose_value, { decimals: 1 })} {item.dose_unit ?? ""}
              </Text>
            ) : null}

            {item.tul_warning ? (
              <Banner
                tone="warning"
                title={i18n.t("fuel.tulCaution")}
                message={item.tul_warning}
              />
            ) : null}

            {item.entry_kind === "fasting" && item.fasting_note ? (
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {item.fasting_note}
              </Text>
            ) : null}

            {item.entry_kind === "alcohol" ? (
              <View style={{ gap: 4 }}>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {formatNumber(item.standard_drinks ?? 1, { decimals: 1 })} standard drink(s) ·{" "}
                  {formatNumber(item.ethanol_g ?? 10, { decimals: 1 })} g ethanol
                  {!noNumbersMode ? ` · ${formatCalories(item.ethanol_kcal ?? 70)}` : ""}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                  {item.hydration_note ?? i18n.t("fuel.alcoholHydrationNote")}
                </Text>
              </View>
            ) : null}
          </View>
        ))
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs + 2,
  },
  entryCard: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
});
