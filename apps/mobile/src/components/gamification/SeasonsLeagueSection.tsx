import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Calendar, Lock, ShieldCheck, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { LeagueOverviewResponse } from "@/src/lib/api";
import { formatLeagueDivision } from "@/src/lib/copy";
import { formatNumber, formatXP } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface SeasonsLeagueSectionProps {
  readonly leagues: LeagueOverviewResponse | null;
  readonly onOpenAccountCentre: () => void;
}

export function SeasonsLeagueSection({
  leagues,
  onOpenAccountCentre,
}: SeasonsLeagueSectionProps) {
  const { palette } = useTheme();

  if (!leagues) {
    return null;
  }

  const divisions = leagues.divisions.length > 0 ? leagues.divisions : ["Open", "Pace", "Stride", "Peak"];

  return (
    <VitalSurface testID="seasons-league-section" elevated style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <View style={styles.titleBlock}>
          <View style={styles.rowInline}>
            <Calendar size={17} color={palette.accentAIText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{leagues.season.title}</Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {leagues.week_key} · {leagues.season.start_date} – {leagues.season.end_date}
          </Text>
        </View>
        <Badge tone="ai" label={formatLeagueDivision(leagues.division)} />
      </View>

      <View style={styles.divisionRow}>
        {divisions.map((div) => {
          const active = div.toLowerCase() === leagues.division.toLowerCase();
          return (
            <Badge
              key={div}
              testID={`league-division-${div}`}
              tone={active ? "lime" : "neutral"}
              label={formatLeagueDivision(div)}
            />
          );
        })}
      </View>

      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        {leagues.encouragement}
      </Text>

      {!leagues.opted_in ? (
        <VitalSurface testID="leagues-optin-notice" style={styles.optInCard}>
          <View style={styles.rowInline}>
            <Lock size={15} color={palette.accentCyan} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              Private by Default (Opt-In)
            </Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Turn on Show on Leaderboards in Account Centre whenever you want to join seasonal
            weekly milestones. Zero relegation pressure.
          </Text>
          <VitalButton
            testID="leagues-manage-optin-btn"
            label="Manage Opt-In"
            variant="secondary"
            compact
            onPress={onOpenAccountCentre}
          />
        </VitalSurface>
      ) : (
        <View style={styles.standingsList}>
          {leagues.my_standing ? (
            <VitalSurface testID="league-my-standing" style={styles.myStandingCard}>
              <View style={styles.rowBetween}>
                <View style={styles.rowInline}>
                  <ShieldCheck size={15} color={palette.accentLimeText} />
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    Your Weekly Position · #{formatNumber(leagues.my_standing.rank)}
                  </Text>
                </View>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                  {formatXP(leagues.my_standing.weekly_xp)}
                </Text>
              </View>
            </VitalSurface>
          ) : null}

          {leagues.entries.slice(0, 6).map((entry) => (
            <View key={entry.user_id} style={styles.entryRow}>
              <View style={styles.entryLeft}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {formatNumber(entry.rank)}. {entry.display_name}
                </Text>
                <View style={styles.divisionRow}>
                  <Badge tone="neutral" label={formatLeagueDivision(entry.division)} />
                  <Badge
                    tone="cyan"
                    label={`${formatNumber(entry.healthy_days)} healthy day(s)`}
                  />
                  {entry.promoted ? (
                    <Badge
                      tone="lime"
                      icon={<Sparkles size={11} color={palette.accentLimeText} />}
                      label="Rising"
                    />
                  ) : null}
                </View>
              </View>
              <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                {formatNumber(entry.weekly_xp)} XP
              </Text>
            </View>
          ))}
        </View>
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowInline: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  titleBlock: { flex: 1, gap: 2 },
  divisionRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  optInCard: { gap: SPACING.sm },
  standingsList: { gap: SPACING.sm },
  myStandingCard: { gap: 4 },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 4,
  },
  entryLeft: { flex: 1, gap: 4 },
});
