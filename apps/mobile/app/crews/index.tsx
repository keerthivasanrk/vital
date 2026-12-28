import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft, KeyRound, ShieldCheck, Sparkles, Users } from "lucide-react-native";
import { CrewSprintCard } from "@/src/components/crews/CrewSprintCard";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SkeletonBox } from "@/src/components/ui/SkeletonBox";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type CrewItem, type CrewSprint, vitalClient } from "@/src/lib/api";
import { formatCrewSprintDivision, formatLeaderboardCategory } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function CrewsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [crews, setCrews] = useState<CrewItem[]>([]);
  const [selectedSprint, setSelectedSprint] = useState<CrewSprint | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSprint = useCallback(async (communityId: string) => {
    try {
      const sprint = await vitalClient.getCrewSprint(communityId);
      setSelectedSprint(sprint);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Crew Sprint.");
    }
  }, []);

  const loadCrews = useCallback(async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await vitalClient.getCrews();
      setCrews(res.items);
      const target = res.items.find((c) => c.joined) ?? res.items[0];
      if (target) {
        const sprint = await vitalClient.getCrewSprint(target.id);
        setSelectedSprint(sprint);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Crews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCrews();
    }, [loadCrews])
  );

  async function handleJoinByCode(): Promise<void> {
    if (!inviteCode.trim() || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const joined = await vitalClient.joinCrew({ invite_code: inviteCode.trim().toUpperCase() });
      setInviteCode("");
      setStatusMsg(`Joined ${joined.name}.`);
      await loadCrews();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid crew invite code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleMembership(crew: CrewItem): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (crew.joined) {
        await vitalClient.leaveCrew(crew.id);
        setStatusMsg(`Left ${crew.name}.`);
      } else {
        await vitalClient.joinCrew({ community_id: crew.id });
        setStatusMsg(`Joined ${crew.name}.`);
      }
      await loadCrews();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update crew membership.");
    } finally {
      setBusy(false);
    }
  }

  function openPulseForCrew(communityId: string): void {
    router.push({ pathname: "/(tabs)/pulse", params: { communityId } });
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.backBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          <ChevronLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <Text style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
          Crews &amp; Weekly Sprints
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadCrews} /> : null}
        {statusMsg ? (
          <Text style={[TYPE.secondary, { color: palette.successText }]}>{statusMsg}</Text>
        ) : null}

        <VitalSurface elevated style={{ gap: SPACING.sm }}>
          <View style={styles.rowIcon}>
            <KeyRound size={16} color={palette.accentCyan} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Join by Invite Code</Text>
          </View>
          <View style={styles.codeRow}>
            <View style={{ flex: 1 }}>
              <VitalInput
                testID="crew-invite-code-input"
                placeholder="Enter Crew invite code..."
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
              />
            </View>
            <VitalButton
              testID="crew-join-code-btn"
              label="Join"
              compact
              loading={busy}
              disabled={inviteCode.trim().length < 3}
              onPress={() => void handleJoinByCode()}
            />
          </View>
        </VitalSurface>

        {loading && crews.length === 0 ? (
          <SkeletonBox height={160} />
        ) : selectedSprint ? (
          <CrewSprintCard sprint={selectedSprint} onOpenPulseFeed={openPulseForCrew} />
        ) : null}

        <View style={styles.rowIcon}>
          <Users size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>All Crews</Text>
        </View>

        {crews.length === 0 && !loading ? (
          <EmptyState
            title="No crews published yet"
            description="Official VITAL crews and weekly sprints will appear here."
          />
        ) : (
          crews.map((crew) => (
            <VitalSurface key={crew.id} style={{ gap: SPACING.sm }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.badgeRow}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{crew.name}</Text>
                    {crew.is_official ? (
                      <Badge
                        testID={`crew-official-${crew.id}`}
                        tone="lime"
                        label="Official"
                        icon={<ShieldCheck size={11} color={palette.accentLimeText} />}
                      />
                    ) : null}
                  </View>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {formatLeaderboardCategory(crew.category)} · {formatNumber(crew.member_count)}{" "}
                    member(s)
                    {crew.active_sprint
                      ? ` · ${formatCrewSprintDivision(crew.active_sprint.division)}`
                      : ""}
                  </Text>
                  <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                    {crew.description}
                  </Text>
                  {crew.invite_code ? (
                    <Badge tone="cyan" label={`Invite ${crew.invite_code}`} />
                  ) : null}
                </View>
              </View>

              <View style={styles.actionsRow}>
                <VitalButton
                  testID={`crew-toggle-${crew.id}`}
                  label={crew.joined ? "Leave" : "Join Crew"}
                  variant={crew.joined ? "ghost" : "primary"}
                  compact
                  disabled={busy}
                  onPress={() => void handleToggleMembership(crew)}
                />
                <VitalButton
                  testID={`crew-sprint-btn-${crew.id}`}
                  label="View Sprint"
                  variant="secondary"
                  compact
                  onPress={() => void loadSprint(crew.id)}
                />
                <VitalButton
                  testID={`crew-pulse-link-${crew.id}`}
                  label="Pulse Feed"
                  variant="secondary"
                  compact
                  icon={<Sparkles size={14} color={palette.accentCyan} />}
                  onPress={() => openPulseForCrew(crew.id)}
                />
              </View>
            </VitalSurface>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 40 },
  rowIcon: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  codeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  badgeRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
