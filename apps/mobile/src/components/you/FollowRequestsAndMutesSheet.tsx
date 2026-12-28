import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ShieldCheck, UserCheck, UserMinus, UserPlus, Volume2 } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { type FollowListUser } from "@/src/components/you/YouSheets";
import { useTheme } from "@/src/context/ThemeContext";
import type { FollowRequestItem, MutedUserItem, SuggestedChaserItem } from "@/src/lib/api";
import { formatFollowRequestStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface FollowRequestsAndMutesSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly sheetError: string | null;
  readonly busyId: string | null;
  readonly followRequests: readonly FollowRequestItem[];
  readonly mutedUsers: readonly MutedUserItem[];
  readonly chasers: readonly FollowListUser[];
  readonly suggestedChasers: readonly SuggestedChaserItem[];
  readonly chaseStatuses: Readonly<Record<string, string>>;
  readonly onRespondRequest: (requestId: string, action: "accept" | "reject") => void;
  readonly onUnmuteUser: (userId: string) => void;
  readonly onRemoveChaser: (userId: string) => void;
  readonly onChaseSuggested: (userId: string) => void;
  readonly onSelectUser: (userId: string) => void;
}

export function FollowRequestsAndMutesSheet({
  visible,
  onClose,
  sheetError,
  busyId,
  followRequests,
  mutedUsers,
  chasers,
  suggestedChasers,
  chaseStatuses,
  onRespondRequest,
  onUnmuteUser,
  onRemoveChaser,
  onChaseSuggested,
  onSelectUser,
}: FollowRequestsAndMutesSheetProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Requests, Mutes & Chasers"
      subtitle="Manage private follow approvals, silent mutes, and chaser suggestions"
    >
      {sheetError ? <ErrorBanner message={sheetError} /> : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <UserCheck size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Follow Requests</Text>
        </View>
        {followRequests.length === 0 ? (
          <EmptyState
            title="No pending follow requests"
            description="Incoming private-account follow requests will appear here."
          />
        ) : (
          followRequests.map((req) => (
            <VitalSurface key={req.id} elevated style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {req.display_name}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  @{req.username ?? "athlete"} · {formatFollowRequestStatus(req.status)}
                </Text>
              </View>
              <View style={styles.actionsRow}>
                <VitalButton
                  testID={`accept-follow-req-${req.id}`}
                  label="Accept"
                  compact
                  disabled={busyId === req.id}
                  onPress={() => onRespondRequest(req.id, "accept")}
                />
                <VitalButton
                  testID={`reject-follow-req-${req.id}`}
                  label="Reject"
                  variant="secondary"
                  compact
                  disabled={busyId === req.id}
                  onPress={() => onRespondRequest(req.id, "reject")}
                />
              </View>
            </VitalSurface>
          ))
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Volume2 size={16} color={palette.accentCyan} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Muted Users</Text>
        </View>
        {mutedUsers.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            No muted athletes right now.
          </Text>
        ) : (
          mutedUsers.map((m) => (
            <VitalSurface key={m.user_id} elevated style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {m.display_name}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  @{m.username ?? "athlete"}
                </Text>
              </View>
              <VitalButton
                testID={`unmute-user-${m.user_id}`}
                label="Unmute"
                variant="secondary"
                compact
                disabled={busyId === m.user_id}
                onPress={() => onUnmuteUser(m.user_id)}
              />
            </VitalSurface>
          ))
        )}
      </View>

      {chasers.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <UserMinus size={16} color={palette.textSecondary} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Manage Chasers</Text>
          </View>
          {chasers.map((c) => (
            <VitalSurface key={c.user_id} elevated style={styles.rowCard}>
              <Pressable
                style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
                onPress={() => onSelectUser(c.user_id)}
              >
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{c.display_name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  @{c.username ?? "athlete"} · Rank {formatNumber(c.level)}
                </Text>
              </Pressable>
              <VitalButton
                testID={`remove-chaser-${c.user_id}`}
                label="Remove"
                variant="ghost"
                compact
                disabled={busyId === c.user_id}
                onPress={() => onRemoveChaser(c.user_id)}
              />
            </VitalSurface>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <UserPlus size={16} color={palette.accentAI} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Suggested Chasers</Text>
        </View>
        {suggestedChasers.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Suggestions update as you connect with athletes and join Crews.
          </Text>
        ) : (
          suggestedChasers.map((s) => {
            const st = chaseStatuses[s.user_id] ?? "none";
            return (
              <VitalSurface key={s.user_id} elevated style={styles.rowCard}>
                <Pressable
                  style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
                  onPress={() => onSelectUser(s.user_id)}
                >
                  <View style={styles.nameRow}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {s.display_name}
                    </Text>
                    {s.is_coach ? (
                      <Badge
                        tone="ai"
                        label="Coach"
                        icon={<ShieldCheck size={11} color={palette.accentAIText} />}
                      />
                    ) : null}
                  </View>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    @{s.username ?? "athlete"} · {formatNumber(s.mutual_chasers_count)} mutual
                  </Text>
                </Pressable>
                <VitalButton
                  testID={`chase-suggested-${s.user_id}`}
                  label={formatFollowRequestStatus(st)}
                  variant={st === "none" ? "primary" : "secondary"}
                  compact
                  disabled={busyId === s.user_id || st !== "none"}
                  onPress={() => onChaseSuggested(s.user_id)}
                />
              </VitalSurface>
            );
          })
        )}
      </View>
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  actionsRow: { flexDirection: "row", gap: 8 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
});
