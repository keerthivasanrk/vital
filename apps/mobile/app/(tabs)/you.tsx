import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { YouProfileHeader } from "@/src/components/you/YouProfileHeader";
import { type FollowListUser, YouSheets } from "@/src/components/you/YouSheets";
import { type YouTabId, YouTabContent } from "@/src/components/you/YouTabContent";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { type SocialUserProfile, vitalClient } from "@/src/lib/api";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

const YOU_TABS: readonly { readonly id: YouTabId; readonly label: string }[] = [
  { id: "posts", label: "Posts" },
  { id: "achievements", label: "Achievements" },
  { id: "workouts", label: "Workouts" },
  { id: "progress", label: "Progress" },
];

export default function YouProfileScreen() {
  const router = useRouter();
  const { userId, me, refreshMe } = useAuth();
  const { palette } = useTheme();
  const tabContentPadding = useTabContentPadding();

  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);
  const [tab, setTab] = useState<YouTabId>("posts");
  const [showEdit, setShowEdit] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editBio, setEditBio] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editCity, setEditCity] = useState("");
  const [followSheet, setFollowSheet] = useState<"chasers" | "chasing" | null>(null);
  const [followList, setFollowList] = useState<FollowListUser[]>([]);

  const loadYou = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await vitalClient.getSocialProfile(userId);
      setProfile(p);
      setEditBio(p.bio ?? "");
      setEditUsername(p.username ?? "");
      setEditCity(p.location_city ?? "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your profile.");
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void loadYou();
    }, [loadYou])
  );

  async function openFollowList(kind: "chasers" | "chasing"): Promise<void> {
    if (!userId) return;
    setSheetError(null);
    setFollowSheet(kind);
    try {
      const res =
        kind === "chasers"
          ? await vitalClient.getChasers(userId)
          : await vitalClient.getChasing(userId);
      setFollowList(res.items);
    } catch (err) {
      setFollowList([]);
      setSheetError(err instanceof Error ? err.message : `Could not load ${kind}.`);
    }
  }

  async function handleSaveProfile(): Promise<void> {
    if (savingProfile) return;
    setSavingProfile(true);
    setSheetError(null);
    try {
      await vitalClient.updateProfile({
        username: editUsername.trim() || undefined,
        bio: editBio.trim(),
        location_city: editCity.trim() || undefined,
      });
      await refreshMe();
      setShowEdit(false);
      await loadYou();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not save profile changes.");
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadYou()}
            tintColor={palette.accentLimeText}
          />
        }
      >
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadYou} /> : null}

        <YouProfileHeader
          username={profile?.username ?? me?.username ?? "vital"}
          displayName={profile?.display_name ?? me?.display_name ?? "VITAL Athlete"}
          profile={profile}
          onOpenAccountCentre={() => router.push("/account-centre")}
          onOpenFollowList={(kind) => void openFollowList(kind)}
          onEditProfile={() => {
            setSheetError(null);
            setShowEdit(true);
          }}
          onShareProfile={() =>
            void Share.share({
              message: `Follow @${profile?.username ?? "vital"} on VITAL — Rank ${profile?.level ?? 1} (${profile?.rank_title ?? "Beginner"}).`,
            })
          }
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.tabStrip, { borderBottomColor: palette.divider }]}
          contentContainerStyle={styles.tabRow}
        >
          {YOU_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.tabBtn,
                  { borderBottomColor: active ? palette.accentLime : "transparent" },
                ]}
              >
                <Text
                  style={[
                    TYPE.secondary,
                    { color: active ? palette.textPrimary : palette.textSecondary, fontWeight: "700" },
                  ]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <YouTabContent
          tab={tab}
          profile={profile}
          onOpenPulse={() => router.push("/(tabs)/pulse")}
          onOpenTrain={() => router.push("/train")}
          onOpenFuel={() => router.push("/fuel")}
        />
      </ScrollView>

      <YouSheets
        showEdit={showEdit}
        onCloseEdit={() => setShowEdit(false)}
        editUsername={editUsername}
        onChangeEditUsername={setEditUsername}
        editBio={editBio}
        onChangeEditBio={setEditBio}
        editCity={editCity}
        onChangeEditCity={setEditCity}
        savingProfile={savingProfile}
        onSaveProfile={() => void handleSaveProfile()}
        followSheet={followSheet}
        onCloseFollowSheet={() => setFollowSheet(null)}
        followList={followList}
        sheetError={sheetError}
        onSelectUser={(uid) => {
          setFollowSheet(null);
          router.push({ pathname: "/social-profile", params: { userId: uid } });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  tabStrip: { borderBottomWidth: StyleSheet.hairlineWidth },
  tabRow: { flexDirection: "row", gap: SPACING.md },
  tabBtn: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
