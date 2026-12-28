import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import type { StoryItemV2 } from "@/src/lib/api";
import { TYPE } from "@/src/theme/tokens";

export type PulseStoryItem = StoryItemV2;

interface PulseStoriesStripProps {
  readonly stories: readonly StoryItemV2[];
  readonly seenStories: Readonly<Record<string, boolean>>;
  readonly onAddStory: () => void;
  readonly onOpenStory: (story: StoryItemV2) => void;
}

export function PulseStoriesStrip({
  stories,
  seenStories,
  onAddStory,
  onOpenStory,
}: PulseStoriesStripProps) {
  const { palette } = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.storiesRow}
    >
      <Pressable
        testID="add-story-btn"
        onPress={onAddStory}
        accessibilityRole="button"
        accessibilityLabel="Add story"
        style={styles.storyItem}
      >
        <View
          style={[
            styles.storyRing,
            { borderColor: palette.accentLimeText, backgroundColor: palette.surfaceElevated },
          ]}
        >
          <Plus size={20} color={palette.accentLimeText} />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Add Story</Text>
      </Pressable>

      {stories.map((st) => {
        const seen = Boolean(seenStories[st.id] || st.viewer_has_viewed);
        return (
          <Pressable
            key={st.id}
            testID={`story-item-${st.id}`}
            onPress={() => onOpenStory(st)}
            accessibilityRole="button"
            accessibilityLabel={`View story from ${st.author_name}`}
            style={styles.storyItem}
          >
            <View
              style={[
                styles.storyRing,
                {
                  borderColor: seen ? palette.borderSubtle : palette.accentLimeText,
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
  );
}

const styles = StyleSheet.create({
  storiesRow: { gap: 12 },
  storyItem: { width: 68, alignItems: "center", gap: 6 },
  storyRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
