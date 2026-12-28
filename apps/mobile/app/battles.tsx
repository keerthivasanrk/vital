import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { MailCheck, Plus, Swords } from "lucide-react-native";
import { BattlesCommunitySections } from "@/src/components/battles/BattlesCommunitySections";
import { BattleStandingsModal } from "@/src/components/battles/BattleStandingsModal";
import { BattleWizardSheet } from "@/src/components/battles/BattleWizardSheet";
import { LeaderboardSectionCard } from "@/src/components/battles/LeaderboardSectionCard";
import { useBattlesState } from "@/src/components/battles/useBattlesState";
import { SeasonsLeagueSection } from "@/src/components/gamification/SeasonsLeagueSection";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { formatBattleCategory, formatBattleVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function BattlesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { palette } = useTheme();
  const state = useBattlesState(userId);
  const { loadAll } = state;

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadAll} /> : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.successText }]}>{state.statusMsg}</Text>
      ) : null}

      {state.invites.length > 0 ? (
        <VitalSurface testID="battle-invites-card" elevated style={{ gap: SPACING.sm }}>
          <View style={styles.rowBetween}>
            <View style={styles.titleRow}>
              <MailCheck size={17} color={palette.accentCyan} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Battle Invites</Text>
            </View>
            <Badge tone="cyan" label={`${formatNumber(state.invites.length)} pending`} />
          </View>
          {state.invites.map((inv) => (
            <VitalSurface key={inv.id} style={styles.inviteRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {inv.challenge_title}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  Invited by {inv.inviter_name} · {formatBattleCategory(inv.category)}
                </Text>
              </View>
              <View style={styles.inviteActions}>
                <VitalButton
                  testID={`accept-battle-invite-${inv.id}`}
                  label="Accept"
                  compact
                  disabled={state.busy}
                  onPress={() => void state.handleRespondInvite(inv.id, "accept")}
                />
                <VitalButton
                  testID={`decline-battle-invite-${inv.id}`}
                  label="Decline"
                  variant="secondary"
                  compact
                  disabled={state.busy}
                  onPress={() => void state.handleRespondInvite(inv.id, "decline")}
                />
              </View>
            </VitalSurface>
          ))}
        </VitalSurface>
      ) : null}

      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Swords size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Friend Battles</Text>
          </View>
          <VitalButton
            testID="open-battle-wizard-btn"
            label="New / Join Code"
            compact
            icon={<Plus size={15} color={palette.accentLimeInk} />}
            onPress={() => {
              state.setSheetError(null);
              state.setShowWizard(true);
            }}
          />
        </View>

        {state.challenges.length === 0 ? (
          <EmptyState
            title="No active battles yet"
            description="Start a private 7-day consistency, steps, hydration, or workout battle or join with an invite code."
            actionLabel="Start 7-Day Battle"
            onAction={() => {
              state.setSheetError(null);
              state.setShowWizard(true);
            }}
          />
        ) : (
          state.challenges.map((c) => (
            <Pressable
              key={c.id}
              testID={`battle-card-${c.id}`}
              onPress={() => void state.openStandings(c.id)}
              accessibilityRole="button"
              accessibilityLabel={`Open standings for ${c.title}`}
            >
              <VitalSurface style={styles.battleCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{c.title}</Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                      {formatNumber(c.participants.length)} participant(s) ·{" "}
                      {formatBattleCategory(c.category)}
                    </Text>
                    <View style={styles.badgeRow}>
                      <Badge
                        tone={c.visibility === "private" ? "neutral" : "cyan"}
                        label={formatBattleVisibility(c.visibility ?? "private")}
                      />
                      {c.invite_code ? <Badge tone="lime" label={`Code ${c.invite_code}`} /> : null}
                      {c.is_template ? <Badge tone="ai" label="Template" /> : null}
                    </View>
                  </View>
                  <View style={styles.cardButtons}>
                    <VitalButton
                      testID={`open-standings-${c.id}`}
                      label="Standings"
                      variant="secondary"
                      compact
                      onPress={() => void state.openStandings(c.id)}
                    />
                    <VitalButton
                      testID={`join-battle-${c.id}`}
                      label="Join"
                      variant="ghost"
                      compact
                      disabled={state.busy}
                      onPress={() => void state.handleJoinChallenge(c.id)}
                    />
                  </View>
                </View>
              </VitalSurface>
            </Pressable>
          ))
        )}
      </VitalSurface>

      <SeasonsLeagueSection
        leagues={state.leagues}
        onOpenAccountCentre={() => router.push("/account-centre")}
      />

      <LeaderboardSectionCard
        category={state.lbCategory}
        onSelectCategory={state.setLbCategory}
        scope={state.lbScope}
        onSelectScope={state.setLbScope}
        verifiedOnly={state.verifiedOnly}
        onToggleVerifiedOnly={state.setVerifiedOnly}
        entries={state.leaderboard}
      />

      <BattlesCommunitySections
        achievements={state.achievements}
        communities={state.communities}
        busy={state.busy}
        onJoinCommunity={(id, name) => void state.handleJoinCommunity(id, name)}
        onOpenCrews={() => router.push("/crews")}
      />

      <BattleWizardSheet
        visible={state.showWizard}
        onClose={() => state.setShowWizard(false)}
        busy={state.busy}
        sheetError={state.sheetError}
        chasers={state.chasers}
        onCreateBattle={(input) => void state.handleCreateBattle(input)}
        onJoinByCode={(code) => void state.handleJoinByCode(code)}
      />

      <BattleStandingsModal
        visible={state.showStandings}
        standings={state.standings}
        loading={state.loadingStandings}
        finalizing={state.finalizing}
        finalizeSummary={state.finalizeSummary}
        sheetError={state.sheetError}
        onClose={() => state.setShowStandings(false)}
        onFinalize={(cid) => void state.handleFinalizeBattle(cid)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inviteRow: { gap: SPACING.sm },
  inviteActions: { flexDirection: "row", gap: 8 },
  battleCard: { gap: SPACING.xs },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  cardButtons: { flexDirection: "row", gap: 6, alignItems: "center" },
});
