import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Award, Lock, MessageCircle, ShieldBan } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { SocialUserProfile, vitalClient } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function SocialProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const router = useRouter();
  const { palette } = useTheme();
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);

  const loadProfile = useCallback(async () => {
    if (!userId) return;
    const p = await vitalClient.getSocialProfile(userId);
    setProfile(p);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );

  if (!profile) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background, padding: SPACING.xl }}>
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.background }} contentContainerStyle={styles.scroll}>
      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{profile.display_name}</Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          @{profile.username ?? "athlete"} · Rank {profile.level} ({profile.rank_title})
        </Text>
        <Text style={[TYPE.body, { color: palette.textPrimary }]}>
          {profile.bio || "VITAL athlete"}
        </Text>
        <Text style={[TYPE.caption, { color: palette.accentLime }]}>
          {profile.chasers_count} Chasers · {profile.chasing_count} Chasing · {profile.total_xp} VITAL XP
        </Text>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <VitalButton
            label={profile.is_chasing ? "Chasing" : "Chase"}
            variant={profile.is_chasing ? "secondary" : "primary"}
            compact
            style={{ flex: 1 }}
            onPress={async () => {
              if (profile.is_chasing) {
                await vitalClient.unfollowUser(profile.user_id);
              } else {
                await vitalClient.followUser(profile.user_id);
              }
              await loadProfile();
            }}
          />
          <VitalButton
            label="Message"
            variant="secondary"
            compact
            icon={<MessageCircle size={15} color={palette.textPrimary} />}
            style={{ flex: 1 }}
            onPress={async () => {
              await vitalClient.startConversation([profile.user_id]);
              router.push("/(tabs)/inbox");
            }}
          />
          <VitalButton
            label="Block"
            variant="ghost"
            compact
            icon={<ShieldBan size={15} color={palette.error} />}
            onPress={async () => {
              await vitalClient.blockUser(profile.user_id);
              router.back();
            }}
          />
        </View>
      </VitalSurface>

      {profile.is_private_account && !profile.is_chasing ? (
        <VitalSurface style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Lock size={18} color={palette.textSecondary} />
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            This account is private. Chase them to see their posts.
          </Text>
        </VitalSurface>
      ) : (
        <VitalSurface style={{ gap: 10 }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Achievements &amp; Posts</Text>
          {profile.achievements.map((a) => (
            <View key={a.code} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Award size={16} color={palette.accentLime} />
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.name}</Text>
            </View>
          ))}
          {profile.posts.map((p) => (
            <Text key={p.id} style={[TYPE.body, { color: palette.textSecondary }]}>
              • {p.caption}
            </Text>
          ))}
        </VitalSurface>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
