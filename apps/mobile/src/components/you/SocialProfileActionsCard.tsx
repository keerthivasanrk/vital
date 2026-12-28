import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { MessageCircle, ShieldBan, UserMinus, Volume2, VolumeX } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SocialUserProfile } from "@/src/lib/api";
import { formatFollowRequestStatus } from "@/src/lib/copy";
import { formatNumber, formatXP } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface SocialProfileActionsCardProps {
  readonly profile: SocialUserProfile;
  readonly followStatus: string;
  readonly isMuted: boolean;
  readonly busy: boolean;
  readonly onFollowToggle: () => void;
  readonly onMessage: () => void;
  readonly onToggleMute: () => void;
  readonly onRemoveChaser: () => void;
  readonly onBlock: () => void;
}

export function SocialProfileActionsCard({
  profile,
  followStatus,
  isMuted,
  busy,
  onFollowToggle,
  onMessage,
  onToggleMute,
  onRemoveChaser,
  onBlock,
}: SocialProfileActionsCardProps) {
  const { palette } = useTheme();
  const followLabel = formatFollowRequestStatus(followStatus);
  const isAccepted = followStatus === "accepted" || profile.is_chasing;

  return (
    <VitalSurface elevated style={{ gap: SPACING.md }}>
      <View style={styles.titleRow}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile.display_name}</Text>
        {profile.is_coach ? <Badge tone="ai" label="Verified Coach" /> : null}
      </View>
      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        @{profile.username ?? "athlete"} · Rank {formatNumber(profile.level)} ({profile.rank_title})
      </Text>
      <Text style={[TYPE.body, { color: palette.textPrimary }]}>
        {profile.bio || "VITAL athlete"}
      </Text>
      <Text
        style={[TYPE.caption, styles.tabular, { color: palette.accentLimeText, fontWeight: "700" }]}
      >
        {formatNumber(profile.chasers_count)} Chasers · {formatNumber(profile.chasing_count)}{" "}
        Chasing · {formatXP(profile.total_xp)}
      </Text>

      <View style={styles.actionsRow}>
        <VitalButton
          testID="social-profile-follow-btn"
          label={followLabel}
          variant={isAccepted || followStatus === "pending" ? "secondary" : "primary"}
          compact
          disabled={busy}
          style={{ flex: 1, minWidth: 96 }}
          onPress={onFollowToggle}
        />
        <VitalButton
          label="Message"
          variant="secondary"
          compact
          disabled={busy}
          icon={<MessageCircle size={15} color={palette.textPrimary} />}
          style={{ flex: 1, minWidth: 96 }}
          onPress={onMessage}
        />
      </View>

      <View style={styles.actionsRow}>
        <VitalButton
          testID="social-profile-mute-btn"
          label={isMuted ? "Unmute" : "Mute"}
          variant="ghost"
          compact
          disabled={busy}
          icon={
            isMuted ? (
              <Volume2 size={15} color={palette.accentCyan} />
            ) : (
              <VolumeX size={15} color={palette.textSecondary} />
            )
          }
          onPress={onToggleMute}
        />
        <VitalButton
          testID="social-profile-remove-chaser-btn"
          label="Remove Chaser"
          variant="ghost"
          compact
          disabled={busy}
          icon={<UserMinus size={15} color={palette.textSecondary} />}
          onPress={onRemoveChaser}
        />
        <VitalButton
          label="Block"
          variant="ghost"
          compact
          disabled={busy}
          icon={<ShieldBan size={15} color={palette.error} />}
          onPress={onBlock}
        />
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
});
