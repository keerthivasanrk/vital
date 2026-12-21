import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Award, Lock, MessageCircle, ShieldBan } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SkeletonBox } from "@/src/components/ui/SkeletonBox";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type SocialUserProfile, vitalClient } from "@/src/lib/api";
import { formatPostType, formatVisibility } from "@/src/lib/copy";
import { formatNumber, formatXP } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function SocialProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      setErrorMsg("No athlete ID was provided.");
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const p = await vitalClient.getSocialProfile(userId);
      setProfile(p);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load athlete profile.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile])
  );

  async function handleFollowToggle(): Promise<void> {
    if (!profile || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (profile.is_chasing) {
        await vitalClient.unfollowUser(profile.user_id);
      } else {
        await vitalClient.followUser(profile.user_id);
      }
      await loadProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update follow status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMessage(): Promise<void> {
    if (!profile || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.startConversation([profile.user_id]);
      router.push("/(tabs)/inbox");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not start conversation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBlock(): Promise<void> {
    if (!profile || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.blockUser(profile.user_id);
      router.back();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not block athlete.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadProfile} /> : null}

      {loading && !profile ? (
        <SkeletonBox height={180} />
      ) : !profile ? (
        <EmptyState
          title="Profile unavailable"
          description="We could not load this athlete profile right now."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      ) : (
        <>
          <VitalSurface elevated style={{ gap: SPACING.md }}>
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile.display_name}</Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              @{profile.username ?? "athlete"} · Rank {formatNumber(profile.level)} (
              {profile.rank_title})
            </Text>
            <Text style={[TYPE.body, { color: palette.textPrimary }]}>
              {profile.bio || "VITAL athlete"}
            </Text>
            <Text style={[TYPE.caption, styles.tabular, { color: palette.accentLimeText, fontWeight: "700" }]}>
              {formatNumber(profile.chasers_count)} Chasers · {formatNumber(profile.chasing_count)}{" "}
              Chasing · {formatXP(profile.total_xp)}
            </Text>

            <View style={styles.actionsRow}>
              <VitalButton
                label={profile.is_chasing ? "Chasing" : "Chase"}
                variant={profile.is_chasing ? "secondary" : "primary"}
                compact
                disabled={busy}
                style={{ flex: 1, minWidth: 96 }}
                onPress={() => void handleFollowToggle()}
              />
              <VitalButton
                label="Message"
                variant="secondary"
                compact
                disabled={busy}
                icon={<MessageCircle size={15} color={palette.textPrimary} />}
                style={{ flex: 1, minWidth: 96 }}
                onPress={() => void handleMessage()}
              />
              <VitalButton
                label="Block"
                variant="ghost"
                compact
                disabled={busy}
                icon={<ShieldBan size={15} color={palette.error} />}
                onPress={() => void handleBlock()}
              />
            </View>
          </VitalSurface>

          {profile.is_private_account && !profile.is_chasing ? (
            <VitalSurface style={styles.privateRow}>
              <Lock size={18} color={palette.textSecondary} />
              <Text style={[TYPE.secondary, { color: palette.textSecondary, flex: 1 }]}>
                This account is private. Chase them to see their posts.
              </Text>
            </VitalSurface>
          ) : (
            <VitalSurface style={{ gap: 10 }}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                Achievements &amp; Posts
              </Text>
              {profile.achievements.length === 0 && profile.posts.length === 0 ? (
                <EmptyState
                  title="No public posts or trophies yet"
                  description="Achievements and Pulse posts shared by this athlete will appear here."
                />
              ) : (
                <>
                  {profile.achievements.map((a) => (
                    <View key={a.code} style={styles.achRow}>
                      <Award size={16} color={palette.accentLimeText} />
                      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                        {a.name}
                      </Text>
                    </View>
                  ))}
                  {profile.posts.map((p) => (
                    <View key={p.id} style={{ gap: 2 }}>
                      <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                        {formatPostType(p.post_type)} · {formatVisibility(p.visibility)}
                      </Text>
                      <Text style={[TYPE.body, { color: palette.textSecondary }]}>
                        {p.caption}
                      </Text>
                    </View>
                  ))}
                </>
              )}
            </VitalSurface>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  privateRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  achRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  tabular: { fontVariant: ["tabular-nums"] },
});
