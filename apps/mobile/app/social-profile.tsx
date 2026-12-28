import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Lock } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SkeletonBox } from "@/src/components/ui/SkeletonBox";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { ShowcaseTimeline } from "@/src/components/you/ShowcaseTimeline";
import { SocialProfileActionsCard } from "@/src/components/you/SocialProfileActionsCard";
import { useTheme } from "@/src/context/ThemeContext";
import { type SocialUserProfile, type UserShowcaseResponse, vitalClient } from "@/src/lib/api";
import { formatPostType, formatVisibility } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function SocialProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);
  const [showcase, setShowcase] = useState<UserShowcaseResponse | null>(null);
  const [followStatus, setFollowStatus] = useState<string>("none");
  const [isMuted, setIsMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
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
      setFollowStatus(p.follow_status ?? (p.is_chasing ? "accepted" : "none"));
      const [scRes, muteRes] = await Promise.allSettled([
        vitalClient.getUserShowcase(userId),
        vitalClient.getMutedUsers(),
      ]);
      if (scRes.status === "fulfilled") setShowcase(scRes.value);
      if (muteRes.status === "fulfilled") {
        setIsMuted(muteRes.value.items.some((m) => m.user_id === userId));
      }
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
      if (profile.is_chasing || followStatus === "accepted") {
        await vitalClient.unfollowUser(profile.user_id);
        setFollowStatus("none");
        await loadProfile();
      } else {
        const res = await vitalClient.followUser(profile.user_id);
        const nextStatus = res?.status ?? (res?.chasing ? "accepted" : "pending");
        setFollowStatus(nextStatus);
        if (nextStatus === "accepted") {
          await loadProfile();
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update follow status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleMute(): Promise<void> {
    if (!profile || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (isMuted) {
        await vitalClient.unmuteUser(profile.user_id);
        setIsMuted(false);
        setStatusMsg("Unmuted athlete.");
      } else {
        await vitalClient.muteUser(profile.user_id);
        setIsMuted(true);
        setStatusMsg("Muted silently. Their posts and stories will stay hidden.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update mute setting.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveChaser(): Promise<void> {
    if (!profile || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.removeChaser(profile.user_id);
      setStatusMsg("Removed from your chasers.");
      await loadProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove chaser.");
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
      {statusMsg ? <Text style={[TYPE.secondary, { color: palette.successText }]}>{statusMsg}</Text> : null}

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
          <SocialProfileActionsCard
            profile={profile}
            followStatus={followStatus}
            isMuted={isMuted}
            busy={busy}
            onFollowToggle={() => void handleFollowToggle()}
            onMessage={() => void handleMessage()}
            onToggleMute={() => void handleToggleMute()}
            onRemoveChaser={() => void handleRemoveChaser()}
            onBlock={() => void handleBlock()}
          />

          {profile.is_private_account && !profile.is_chasing ? (
            <VitalSurface style={styles.privateRow}>
              <Lock size={18} color={palette.textSecondary} />
              <Text style={[TYPE.secondary, { color: palette.textSecondary, flex: 1 }]}>
                {followStatus === "pending"
                  ? "Your follow request is pending approval. Posts will unlock once accepted."
                  : "This account is private. Chase them to see their showcase and posts."}
              </Text>
            </VitalSurface>
          ) : (
            <>
              <ShowcaseTimeline showcase={showcase} profile={profile} />
              {profile.posts.length > 0 ? (
                <VitalSurface style={{ gap: 10 }}>
                  <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Recent Posts</Text>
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
                </VitalSurface>
              ) : null}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  privateRow: { flexDirection: "row", alignItems: "center", gap: 10 },
});
