import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MapPin, Settings, Share2, Trophy } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SocialUserProfile } from "@/src/lib/api";
import { formatNumber, formatXP } from "@/src/lib/format";
import { TYPE } from "@/src/theme/tokens";

interface YouProfileHeaderProps {
  readonly username: string;
  readonly displayName: string;
  readonly profile: SocialUserProfile | null;
  readonly onOpenAccountCentre: () => void;
  readonly onOpenFollowList: (kind: "chasers" | "chasing") => void;
  readonly onEditProfile: () => void;
  readonly onShareProfile: () => void;
}

export function YouProfileHeader({
  username,
  displayName,
  profile,
  onOpenAccountCentre,
  onOpenFollowList,
  onEditProfile,
  onShareProfile,
}: YouProfileHeaderProps) {
  const { palette } = useTheme();

  return (
    <>
      <View style={styles.topBar}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>@{username}</Text>
        <Pressable
          onPress={onOpenAccountCentre}
          accessibilityRole="button"
          accessibilityLabel="Open Account Centre"
          style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          <Settings size={20} color={palette.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.headerRow}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: palette.accentLimeSoft, borderColor: palette.accentLimeText },
          ]}
        >
          <Text style={[TYPE.hero, { color: palette.accentLimeText }]}>
            {(displayName || "V").slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[TYPE.h2, styles.tabular, { color: palette.textPrimary }]}>
              {formatNumber(profile?.posts.length ?? 0)}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Posts</Text>
          </View>
          <Pressable
            onPress={() => onOpenFollowList("chasers")}
            accessibilityRole="button"
            accessibilityLabel="View chasers"
            style={styles.statBox}
          >
            <Text style={[TYPE.h2, styles.tabular, { color: palette.textPrimary }]}>
              {formatNumber(profile?.chasers_count ?? 0)}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Chasers</Text>
          </Pressable>
          <Pressable
            onPress={() => onOpenFollowList("chasing")}
            accessibilityRole="button"
            accessibilityLabel="View chasing"
            style={styles.statBox}
          >
            <Text style={[TYPE.h2, styles.tabular, { color: palette.textPrimary }]}>
              {formatNumber(profile?.chasing_count ?? 0)}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Chasing</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{displayName}</Text>
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>
          {profile?.bio || "Building consistency, strength, and sustainable daily habits on VITAL."}
        </Text>
        {profile?.location_city ? (
          <View style={styles.cityRow}>
            <MapPin size={13} color={palette.textMuted} />
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>{profile.location_city}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.actionButtons}>
        <VitalButton
          label="Edit Profile"
          variant="secondary"
          compact
          onPress={onEditProfile}
          style={{ flex: 1, minWidth: 130 }}
        />
        <VitalButton
          label="Share Profile"
          variant="secondary"
          compact
          icon={<Share2 size={15} color={palette.textPrimary} />}
          onPress={onShareProfile}
          style={{ flex: 1, minWidth: 130 }}
        />
      </View>

      <VitalSurface elevated style={{ gap: 8 }}>
        <View style={styles.topBarWrap}>
          <View style={styles.rankBadgeRow}>
            <Trophy size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
              Level {formatNumber(profile?.level ?? 1)} · {profile?.rank_title ?? "Beginner"}
            </Text>
          </View>
          <Text
            style={[TYPE.caption, styles.tabular, { color: palette.accentLimeText, fontWeight: "700" }]}
          >
            {formatXP(profile?.total_xp ?? 0)}
          </Text>
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Body measurements &amp; nutrition logs remain private by default.
        </Text>
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  topBarWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rankBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 20 },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  statsRow: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  statBox: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 2 },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  actionButtons: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tabular: { fontVariant: ["tabular-nums"] },
});
