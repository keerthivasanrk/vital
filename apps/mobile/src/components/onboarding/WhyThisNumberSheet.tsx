import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { BookOpen } from "lucide-react-native";
import { Badge, Banner, BottomSheet, SecondaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScientificReferenceItem, TargetExplanation } from "@/src/lib/api";
import { formatReviewStatus } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface WhyThisNumberSheetProps {
  readonly explanation: TargetExplanation | null;
  readonly references: readonly ScientificReferenceItem[];
  readonly onClose: () => void;
}

function formatInputKey(rawKey: string): string {
  return rawKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatInputValue(val: number | string | boolean | null): string {
  if (val === null) return "Not set";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  return String(val);
}

export function WhyThisNumberSheet({
  explanation,
  references,
  onClose,
}: WhyThisNumberSheetProps) {
  const router = useRouter();
  const { palette } = useTheme();

  const linkedRefs = explanation
    ? references.filter((ref) => explanation.source_ids.includes(ref.id))
    : [];
  const shownRefs = linkedRefs.length > 0 ? linkedRefs : references.slice(0, 3);
  const inputEntries = explanation ? Object.entries(explanation.inputs) : [];

  function handleOpenRegistry(): void {
    onClose();
    router.push("/scientific-references");
  }

  return (
    <BottomSheet
      testID="why-this-number-sheet"
      visible={Boolean(explanation)}
      onClose={onClose}
      title={explanation?.title ?? i18n.t("auraPlan.whyNumber")}
      subtitle={
        explanation
          ? `Engine ${explanation.formula_version} · ${i18n.t("auraPlan.whyNumber")}`
          : undefined
      }
      maxHeight={560}
    >
      {explanation ? (
        <View style={styles.content}>
          <View
            style={[
              styles.sectionBox,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
            ]}
          >
            <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
              {i18n.t("auraPlan.formulaLabel").toUpperCase()}
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
              {explanation.formula}
            </Text>
          </View>

          {inputEntries.length > 0 ? (
            <View style={styles.listBlock}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>INPUTS USED</Text>
              {inputEntries.map(([key, val]) => (
                <View
                  key={key}
                  style={[styles.kvRow, { borderBottomColor: palette.divider }]}
                >
                  <Text style={[TYPE.secondary, { color: palette.textSecondary, flex: 1 }]}>
                    {formatInputKey(key)}
                  </Text>
                  <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
                    {formatInputValue(val)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {explanation.assumptions.length > 0 ? (
            <View style={styles.listBlock}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {i18n.t("auraPlan.assumptionsLabel").toUpperCase()}
              </Text>
              {explanation.assumptions.map((item, idx) => (
                <Text key={idx} style={[TYPE.secondary, { color: palette.textPrimary }]}>
                  • {item}
                </Text>
              ))}
            </View>
          ) : null}

          {explanation.conservative_adjustments.length > 0 ? (
            <Banner
              tone="safety"
              title="Safety & Conservative Adjustments"
              message={explanation.conservative_adjustments.join(" ")}
            />
          ) : null}

          {explanation.limitations.length > 0 ? (
            <View style={styles.listBlock}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {i18n.t("auraPlan.limitationsLabel").toUpperCase()}
              </Text>
              {explanation.limitations.map((item, idx) => (
                <Text key={idx} style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  • {item}
                </Text>
              ))}
            </View>
          ) : null}

          {shownRefs.length > 0 ? (
            <View style={styles.listBlock}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                LINKED CITATIONS
              </Text>
              {shownRefs.map((ref) => (
                <View
                  key={ref.id}
                  style={[
                    styles.refRow,
                    { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
                  ]}
                >
                  <View style={styles.refBadges}>
                    <Badge tone="neutral" label={`${ref.org} · ${ref.publication_year}`} />
                    <Badge
                      tone={ref.review_status === "approved" ? "success" : "warning"}
                      label={formatReviewStatus(ref.review_status)}
                    />
                  </View>
                  <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
                    {ref.title}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <SecondaryButton
            testID="open-scientific-refs-btn"
            label="Open Scientific Reference Registry"
            icon={<BookOpen size={16} color={palette.textPrimary} />}
            onPress={handleOpenRegistry}
          />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACING.md },
  sectionBox: { padding: SPACING.md, borderRadius: RADII.md, borderWidth: 1, gap: SPACING.xs },
  listBlock: { gap: SPACING.xs },
  kvRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  refRow: { padding: SPACING.sm, borderRadius: RADII.md, borderWidth: 1, gap: SPACING.xs },
  refBadges: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
});
