import React, { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Bookmark,
  Flag,
  Flame,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trophy,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { FeedPost, vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function PulseScreen() {
  const router = useRouter();
  const { palette } = useTheme();

  const [tab, setTab] = useState<"for_you" | "following" | "clips">("for_you");
  const [refreshing, setRefreshing] = useState(false);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [stories, setStories] = useState<
    Array<{ id: string; user_id: string; author_name: string; title: string }>
  >([]);
  const [seenStories, setSeenStories] = useState<Record<string, boolean>>({});
  const [mutedClips, setMutedClips] = useState(true);

  // Composer sheet
  const [showComposer, setShowComposer] = useState(false);
  const [postType, setPostType] = useState<"flex" | "clip" | "milestone">("flex");
  const [caption, setCaption] = useState("");
  const [cardMetric, setCardMetric] = useState("WORKOUT COMPLETED · +50 XP");
  const [visibility, setVisibility] = useState<"friends" | "public" | "private">("friends");

  // Search athletes sheet
  const [showDiscover, setShowDiscover] = useState(false);
  const [discoverQ, setDiscoverQ] = useState("");
  const [athletes, setAthletes] = useState<
    Array<{ user_id: string; display_name: string; username: string | null; level: number; rank_title: string; is_chasing: boolean }>
  >([]);

  // Comments sheet
  const [commentPost, setCommentPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<Array<{ id: string; author_name: string; content: string }>>([]);
  const [newComment, setNewComment] = useState("");

  // Story preview
  const [activeStory, setActiveStory] = useState<{ author_name: string; title: string } | null>(null);

  const loadPulse = useCallback(async () => {
    setRefreshing(true);
    try {
      const [feedRes, storyRes] = await Promise.all([
        vitalClient.getFeed(tab),
        vitalClient.getStories(),
      ]);
      setPosts(feedRes.items);
      setStories(storyRes);
    } finally {
      setRefreshing(false);
    }
  }, [tab]);

  useFocusEffect(
    useCallback(() => {
      loadPulse();
    }, [loadPulse])
  );

  async function publishPost() {
    if (!caption.trim()) return;
    await vitalClient.createPost({
      post_type: postType,
      caption: caption.trim(),
      visibility,
      achievement_card:
        postType === "flex" || postType === "milestone"
          ? { title: "VITAL FLEX", metric: cardMetric }
          : undefined,
      clip_metadata:
        postType === "clip"
          ? { duration_sec: 15, category: "training", title: caption.trim().slice(0, 48) }
          : undefined,
    });
    setCaption("");
    setShowComposer(false);
    await loadPulse();
  }

  async function openComments(post: FeedPost) {
    setCommentPost(post);
    const res = await vitalClient.getPostComments(post.id);
    setComments(res.items);
  }

  async function searchPeople() {
    const res = await vitalClient.discoverUsers(discoverQ);
    setAthletes(res.items);
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={[TYPE.h1, { color: palette.textPrimary, letterSpacing: -0.5 }]}>PULSE</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              setShowDiscover(true);
              searchPeople();
            }}
            accessibilityRole="button"
            accessibilityLabel="Discover athletes"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Search size={18} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/battles")}
            accessibilityRole="button"
            accessibilityLabel="Battles and leaderboards"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Trophy size={18} color={palette.accentLime} />
          </Pressable>
          <Pressable
            onPress={() => setShowComposer(true)}
            accessibilityRole="button"
            accessibilityLabel="Create post"
            style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}
          >
            <Plus size={19} color={palette.accentLimeInk} />
          </Pressable>
        </View>
      </View>

      {/* Section Switcher: For You | Following | Clips */}
      <View style={styles.tabRow}>
        {(
          [
            { id: "for_you", label: "For You" },
            { id: "following", label: "Following" },
            { id: "clips", label: "Clips" },
          ] as const
        ).map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setTab(t.id)}
            style={[
              styles.tabPill,
              {
                borderBottomColor: tab === t.id ? palette.accentLime : "transparent",
                borderBottomWidth: 2,
              },
            ]}
          >
            <Text
              style={[
                TYPE.bodyStrong,
                { color: tab === t.id ? palette.textPrimary : palette.textSecondary },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadPulse} tintColor={palette.accentLime} />
        }
      >
        {/* Stories Strip */}
        {tab !== "clips" && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <Pressable
              onPress={async () => {
                await vitalClient.createStory("Showing up today!", "friends");
                await loadPulse();
              }}
              style={styles.storyItem}
            >
              <View style={[styles.storyRing, { borderColor: palette.accentLime, backgroundColor: palette.surfaceElevated }]}>
                <Plus size={20} color={palette.accentLime} />
              </View>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Add Story</Text>
            </Pressable>
            {stories.map((st) => {
              const seen = Boolean(seenStories[st.id]);
              return (
                <Pressable
                  key={st.id}
                  onPress={() => {
                    setSeenStories((prev) => ({ ...prev, [st.id]: true }));
                    setActiveStory(st);
                  }}
                  style={styles.storyItem}
                >
                  <View
                    style={[
                      styles.storyRing,
                      {
                        borderColor: seen ? palette.borderSubtle : palette.accentLime,
                        backgroundColor: palette.surface,
                      },
                    ]}
                  >
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {st.author_name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[TYPE.caption, { color: palette.textPrimary }]} numberOfLines={1}>
                    {st.author_name.split(" ")[0]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Feed / Clips Stream */}
        {posts.length === 0 ? (
          <VitalSurface style={{ gap: 10 }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
              {tab === "clips" ? "No Clips yet" : "Your Pulse feed is ready"}
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              Share a Flex achievement card, a workout clip, or find athletes to chase using the Search button above.
            </Text>
            <VitalButton label="Create First Post" onPress={() => setShowComposer(true)} />
          </VitalSurface>
        ) : (
          posts.map((p) => (
            <VitalSurface key={p.id} style={{ gap: SPACING.md }}>
              <View style={styles.postHeader}>
                <Pressable
                  onPress={() => router.push({ pathname: "/social-profile", params: { userId: p.user_id } })}
                  style={styles.authorRow}
                >
                  <View style={[styles.smallAvatar, { backgroundColor: palette.surfaceElevated }]}>
                    <Text style={[TYPE.caption, { color: palette.accentLime }]}>
                      {p.author_name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{p.author_name}</Text>
                    <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                      {p.author_username ? `@${p.author_username} · ` : ""}
                      {p.visibility}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await vitalClient.reportContent("post", p.id, "Reported from Pulse feed");
                    triggerHaptic("light");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Report post"
                  style={styles.reportBtn}
                >
                  <Flag size={16} color={palette.textMuted} />
                </Pressable>
              </View>

              {p.post_type === "clip" ? (
                <View style={[styles.clipBox, { backgroundColor: palette.surfaceElevated }]}>
                  <Video size={32} color={palette.accentAI} />
                  <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
                    {p.clip_metadata?.title || p.caption}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {p.clip_metadata?.duration_sec ?? 15}s Clip · {p.clip_metadata?.category ?? "training"}
                  </Text>
                  <Pressable
                    onPress={() => setMutedClips(!mutedClips)}
                    accessibilityRole="button"
                    accessibilityLabel={mutedClips ? "Unmute clip" : "Mute clip"}
                    style={[styles.muteBtn, { backgroundColor: palette.surface }]}
                  >
                    {mutedClips ? (
                      <VolumeX size={16} color={palette.textSecondary} />
                    ) : (
                      <Volume2 size={16} color={palette.accentLime} />
                    )}
                  </Pressable>
                </View>
              ) : null}

              {p.achievement_card ? (
                <AchievementCard
                  title={p.achievement_card.title || "VITAL FLEX"}
                  metric={p.achievement_card.metric || "MILESTONE"}
                  accent="lime"
                />
              ) : null}

              <Text style={[TYPE.body, { color: palette.textPrimary }]}>{p.caption}</Text>

              <View style={styles.actionsBar}>
                <Pressable
                  onPress={async () => {
                    triggerHaptic("light");
                    await vitalClient.reactToPost(p.id, "fire");
                    await loadPulse();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`React to ${p.author_name} post`}
                  style={styles.actionBtn}
                >
                  <Flame size={18} color={p.user_reaction ? palette.accentLime : palette.textSecondary} />
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{p.reactions_count}</Text>
                </Pressable>
                <Pressable
                  onPress={() => openComments(p)}
                  accessibilityRole="button"
                  accessibilityLabel={`Comments on ${p.author_name} post`}
                  style={styles.actionBtn}
                >
                  <MessageSquare size={18} color={palette.textSecondary} />
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{p.comments_count}</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push("/(tabs)/inbox")}
                  accessibilityRole="button"
                  accessibilityLabel="Share to inbox"
                  style={styles.actionBtn}
                >
                  <Send size={17} color={palette.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await vitalClient.toggleSavePost(p.id);
                    await loadPulse();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={p.is_saved ? "Unsave post" : "Save post"}
                  style={[styles.actionBtn, { marginLeft: "auto" }]}
                >
                  <Bookmark size={18} color={p.is_saved ? palette.accentLime : palette.textSecondary} />
                </Pressable>
              </View>
            </VitalSurface>
          ))
        )}
      </ScrollView>

      {/* Post Composer Sheet */}
      <VitalBottomSheet visible={showComposer} onClose={() => setShowComposer(false)} title="Share on Pulse">
        <View style={styles.chipRow}>
          {(["flex", "milestone", "clip"] as const).map((pt) => (
            <Pressable
              key={pt}
              onPress={() => setPostType(pt)}
              style={[
                styles.chip,
                { backgroundColor: postType === pt ? palette.accentLime : palette.surfaceElevated },
              ]}
            >
              <Text style={[TYPE.caption, { color: postType === pt ? palette.accentLimeInk : palette.textPrimary }]}>
                {pt.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
        {postType !== "clip" && (
          <VitalInput label="Flex Card Headline" value={cardMetric} onChangeText={setCardMetric} />
        )}
        <VitalInput
          label="Caption"
          placeholder="Share your workout, nutrition win, or progress..."
          value={caption}
          onChangeText={setCaption}
          multiline
        />
        <View style={styles.chipRow}>
          {(["friends", "public", "private"] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => setVisibility(v)}
              style={[
                styles.chip,
                { backgroundColor: visibility === v ? palette.accentCyanSoft : palette.surfaceElevated },
              ]}
            >
              <Text style={[TYPE.caption, { color: visibility === v ? palette.accentCyan : palette.textPrimary }]}>
                Visibility: {v}
              </Text>
            </Pressable>
          ))}
        </View>
        <VitalButton label="Publish" onPress={publishPost} />
      </VitalBottomSheet>

      {/* Discover Athletes Sheet */}
      <VitalBottomSheet visible={showDiscover} onClose={() => setShowDiscover(false)} title="Discover Athletes">
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <VitalInput placeholder="Search name or @username..." value={discoverQ} onChangeText={setDiscoverQ} />
          </View>
          <VitalButton label="Go" compact onPress={searchPeople} />
        </View>
        {athletes.map((a) => (
          <View key={a.user_id} style={[styles.postHeader, { paddingVertical: 8 }]}>
            <Pressable
              onPress={() => {
                setShowDiscover(false);
                router.push({ pathname: "/social-profile", params: { userId: a.user_id } });
              }}
              style={{ flex: 1 }}
            >
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.display_name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                @{a.username ?? "athlete"} · Rank {a.level} ({a.rank_title})
              </Text>
            </Pressable>
            <VitalButton
              label={a.is_chasing ? "Chasing" : "Chase"}
              variant={a.is_chasing ? "secondary" : "primary"}
              compact
              onPress={async () => {
                if (a.is_chasing) {
                  await vitalClient.unfollowUser(a.user_id);
                } else {
                  await vitalClient.followUser(a.user_id);
                }
                await searchPeople();
              }}
            />
          </View>
        ))}
      </VitalBottomSheet>

      {/* Comments Sheet */}
      <VitalBottomSheet
        visible={Boolean(commentPost)}
        onClose={() => setCommentPost(null)}
        title="Comments"
      >
        {comments.map((c) => (
          <VitalSurface key={c.id} elevated style={{ gap: 2 }}>
            <Text style={[TYPE.caption, { color: palette.accentLime }]}>{c.author_name}</Text>
            <Text style={[TYPE.body, { color: palette.textPrimary }]}>{c.content}</Text>
          </VitalSurface>
        ))}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <VitalInput placeholder="Add an encouraging comment..." value={newComment} onChangeText={setNewComment} />
          </View>
          <VitalButton
            label="Send"
            compact
            onPress={async () => {
              if (!commentPost || !newComment.trim()) return;
              await vitalClient.addPostComment(commentPost.id, newComment.trim());
              setNewComment("");
              const res = await vitalClient.getPostComments(commentPost.id);
              setComments(res.items);
              await loadPulse();
            }}
          />
        </View>
      </VitalBottomSheet>

      {/* Story Modal Sheet */}
      <VitalBottomSheet
        visible={Boolean(activeStory)}
        onClose={() => setActiveStory(null)}
        title={activeStory?.author_name}
        subtitle="24-hour Pulse Story"
      >
        <AchievementCard title="STORY" metric={activeStory?.title ?? ""} accent="ai" />
      </VitalBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  reportBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabRow: { flexDirection: "row", paddingHorizontal: SPACING.xl, gap: 20, marginBottom: SPACING.sm },
  tabPill: { paddingVertical: 8 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 32 },
  storyItem: { width: 68, alignItems: "center", gap: 6 },
  storyRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  postHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  smallAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  clipBox: {
    height: 220,
    borderRadius: RADII.lg,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  muteBtn: {
    position: "absolute",
    bottom: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  actionsBar: { flexDirection: "row", alignItems: "center", gap: 18, paddingTop: 4 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minWidth: 44,
    minHeight: 44,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill },
});
