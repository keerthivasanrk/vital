import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Award, MapPin, Settings, Share2, Trophy } from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { SocialUserProfile, vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function YouProfileScreen() {
  const router = useRouter();
  const { userId, me, refreshMe } = useAuth();
  const { palette } = useTheme();

  const [refreshing, setRefreshing] = useState(false);
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);
  const [tab, setTab] = useState<"posts" | "achievements" | "workouts" | "progress">("posts");
  const [showEdit, setShowEdit] = useState(false);
  const [editBio, setEditBio] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editCity, setEditCity] = useState("");
  const [followSheet, setFollowSheet] = useState<"chasers" | "chasing" | null>(null);
  const [followList, setFollowList] = useState<
    Array<{ user_id: string; display_name: string; username: string | null; level: number }>
  >([]);

  const loadYou = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    try {
      const p = await vitalClient.getSocialProfile(userId);
      setProfile(p);
      setEditBio(p.bio ?? "");
      setEditUsername(p.username ?? "");
      setEditCity(p.location_city ?? "");
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      loadYou();
    }, [loadYou])
  );

  async function openFollowList(kind: "chasers" | "chasing") {
    if (!userId) return;
    setFollowSheet(kind);
    const res =
      kind === "chasers"
        ? await vitalClient.getChasers(userId)
        : await vitalClient.getChasing(userId);
    setFollowList(res.items);
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadYou} tintColor={palette.accentLime} />}
      >
        {/* Top Bar with Account Centre Access */}
        <View style={styles.topBar}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
            @{profile?.username ?? me?.username ?? "vital"}
          </Text>
          <Pressable
            onPress={() => router.push("/account-centre")}
            accessibilityLabel="Open Account Centre"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Settings size={20} color={palette.textPrimary} />
          </Pressable>
        </View>

        {/* Instagram-Style Header */}
        <View style={styles.headerRow}>
          <View style={[styles.avatar, { backgroundColor: palette.accentLimeSoft, borderColor: palette.accentLime }]}>
            <Text style={[TYPE.hero, { color: palette.accentLime }]}>
              {(profile?.display_name || "V").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile?.posts.length ?? 0}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Posts</Text>
            </View>
            <Pressable onPress={() => openFollowList("chasers")} style={styles.statBox}>
              <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile?.chasers_count ?? 0}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Chasers</Text>
            </Pressable>
            <Pressable onPress={() => openFollowList("chasing")} style={styles.statBox}>
              <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile?.chasing_count ?? 0}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Chasing</Text>
            </Pressable>
          </View>
        </View>

        {/* Identity & Bio */}
        <View style={{ gap: 4 }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{profile?.display_name ?? me?.display_name}</Text>
          <Text style={[TYPE.body, { color: palette.textSecondary }]}>
            {profile?.bio || "Building consistency, strength, and sustainable daily habits on VITAL."}
          </Text>
          {profile?.location_city ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
              <MapPin size={13} color={palette.textMuted} />
              <Text style={[TYPE.caption, { color: palette.textMuted }]}>{profile.location_city}</Text>
            </View>
          ) : null}
        </View>

        {/* Action Buttons */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <VitalButton label="Edit Profile" variant="secondary" compact onPress={() => setShowEdit(true)} style={{ flex: 1 }} />
          <VitalButton
            label="Share Profile"
            variant="secondary"
            compact
            icon={<Share2 size={15} color={palette.textPrimary} />}
            onPress={() =>
              Share.share({
                message: `Follow @${profile?.username ?? "vital"} on VITAL — Rank ${profile?.level ?? 1} (${profile?.rank_title ?? "Beginner"}).`,
              })
            }
            style={{ flex: 1 }}
          />
        </View>

        {/* Fitness Identity Card */}
        <VitalSurface elevated style={{ gap: 8 }}>
          <View style={styles.topBar}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Trophy size={18} color={palette.accentLime} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                LEVEL {profile?.level ?? 1} — {(profile?.rank_title ?? "Beginner").toUpperCase()}
              </Text>
            </View>
            <Text style={[TYPE.caption, { color: palette.accentLime }]}>{profile?.total_xp ?? 0} VITAL XP</Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Body measurements &amp; nutrition logs remain private by default.
          </Text>
        </VitalSurface>

        {/* Profile Content Tabs */}
        <View style={styles.tabRow}>
          {(["posts", "achievements", "workouts", "progress"] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[
                styles.tabBtn,
                { borderBottomColor: tab === t ? palette.accentLime : "transparent" },
              ]}
            >
              <Text style={[TYPE.secondary, { color: tab === t ? palette.textPrimary : palette.textSecondary, fontWeight: "700" }]}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        {tab === "posts" && (
          <View style={{ gap: 12 }}>
            {(profile?.posts ?? []).length === 0 ? (
              <VitalSurface>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  Your shared Pulse posts and Flex cards will appear here.
                </Text>
              </VitalSurface>
            ) : (
              (profile?.posts ?? []).map((p) => (
                <VitalSurface key={p.id} style={{ gap: 6 }}>
                  {p.achievement_card ? (
                    <AchievementCard
                      title={p.achievement_card.title || "FLEX"}
                      metric={p.achievement_card.metric || p.caption}
                    />
                  ) : null}
                  <Text style={[TYPE.body, { color: palette.textPrimary }]}>{p.caption}</Text>
                </VitalSurface>
              ))
            )}
          </View>
        )}

        {tab === "achievements" && (
          <View style={{ gap: 10 }}>
            {(profile?.achievements ?? []).length === 0 ? (
              <VitalSurface>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  Complete your first workout or 7-day consistency streak to unlock VITAL Trophies.
                </Text>
              </VitalSurface>
            ) : (
              (profile?.achievements ?? []).map((a) => (
                <VitalSurface key={a.code} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Award size={20} color={palette.accentLime} />
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.name}</Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{a.description}</Text>
                  </View>
                </VitalSurface>
              ))
            )}
          </View>
        )}

        {tab === "workouts" && (
          <VitalSurface style={{ gap: 10 }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Personal Records</Text>
            {(profile?.personal_records ?? []).length === 0 ? (
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                No PRs recorded yet—open Train to log sets.
              </Text>
            ) : (
              (profile?.personal_records ?? []).map((r, i) => (
                <View key={`${r.exercise_name}-${i}`} style={styles.topBar}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{r.exercise_name}</Text>
                  <Text style={[TYPE.bodyStrong, { color: palette.accentLime }]}>{r.value} kg</Text>
                </View>
              ))
            )}
          </VitalSurface>
        )}

        {tab === "progress" && (
          <VitalSurface style={{ gap: 8 }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Private Health &amp; Progress</Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              Detailed BMI, BMR, TDEE, and weight trends are kept private on your Account &amp; Today overview.
            </Text>
            <VitalButton label="Open Today & Fuel" variant="secondary" compact onPress={() => router.push("/fuel")} />
          </VitalSurface>
        )}
      </ScrollView>

      {/* Edit Profile Sheet */}
      <VitalBottomSheet visible={showEdit} onClose={() => setShowEdit(false)} title="Edit Social Identity">
        <VitalInput label="Username" value={editUsername} onChangeText={setEditUsername} autoCapitalize="none" />
        <VitalInput label="Bio" value={editBio} onChangeText={setEditBio} multiline />
        <VitalInput label="City / Location (Optional)" value={editCity} onChangeText={setEditCity} />
        <VitalButton
          label="Save Profile"
          onPress={async () => {
            await vitalClient.updateProfile({
              username: editUsername.trim() || undefined,
              bio: editBio.trim(),
              location_city: editCity.trim() || undefined,
            });
            await refreshMe();
            setShowEdit(false);
            await loadYou();
          }}
        />
      </VitalBottomSheet>

      {/* Chasers / Chasing Sheet */}
      <VitalBottomSheet
        visible={Boolean(followSheet)}
        onClose={() => setFollowSheet(null)}
        title={followSheet === "chasers" ? "Chasers" : "Chasing"}
      >
        {followList.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>None yet.</Text>
        ) : (
          followList.map((u) => (
            <Pressable
              key={u.user_id}
              onPress={() => {
                setFollowSheet(null);
                router.push({ pathname: "/social-profile", params: { userId: u.user_id } });
              }}
            >
              <VitalSurface elevated style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{u.display_name}</Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>@{u.username ?? "athlete"}</Text>
                </View>
                <Text style={[TYPE.caption, { color: palette.accentLime }]}>Rank {u.level}</Text>
              </VitalSurface>
            </Pressable>
          ))
        )}
      </VitalBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 32 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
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
  statBox: { alignItems: "center", gap: 2 },
  tabRow: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.08)" },
  tabBtn: { paddingVertical: 10, borderBottomWidth: 2, flex: 1, alignItems: "center" },
});
