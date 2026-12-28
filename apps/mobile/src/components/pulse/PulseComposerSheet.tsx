import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Camera, Video } from "lucide-react-native";
import type { AttachedPostMedia } from "@/src/components/pulse/usePulseState";
import { Badge } from "@/src/components/ui/Badge";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { PostTypeV2 } from "@/src/lib/api";
import { formatPostType, formatVisibility, type PostVisibility } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const COMPOSER_TYPES: readonly PostTypeV2[] = [
  "flex",
  "clip",
  "meal",
  "milestone",
  "transformation",
  "general",
];

interface PulseComposerSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly sheetError: string | null;
  readonly postType: PostTypeV2;
  readonly onSelectPostType: (value: PostTypeV2) => void;
  readonly cardMetric: string;
  readonly onChangeCardMetric: (val: string) => void;
  readonly caption: string;
  readonly onChangeCaption: (val: string) => void;
  readonly visibility: PostVisibility;
  readonly onSelectVisibility: (val: PostVisibility) => void;
  readonly macrosVisible: boolean;
  readonly onChangeMacrosVisible: (val: boolean) => void;
  readonly blurPreview: boolean;
  readonly onChangeBlurPreview: (val: boolean) => void;
  readonly attachedMedia: AttachedPostMedia | null;
  readonly uploadingMedia: boolean;
  readonly onAttachMedia: (kind: "image" | "video") => void;
  readonly onRemoveMedia: () => void;
  readonly publishing: boolean;
  readonly onPublish: () => void;
}

export function PulseComposerSheet(props: PulseComposerSheetProps) {
  const { palette } = useTheme();
  const showBlurOption =
    props.postType === "transformation" ||
    props.postType === "progress_photo" ||
    props.attachedMedia?.media_type === "image";

  return (
    <VitalBottomSheet visible={props.visible} onClose={props.onClose} title="Share on Pulse">
      {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
      <View style={styles.chipRow}>
        {COMPOSER_TYPES.map((pt) => {
          const active = props.postType === pt;
          return (
            <Pressable
              key={pt}
              testID={`composer-type-${pt}`}
              onPress={() => props.onSelectPostType(pt)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatPostType(pt)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {props.postType === "flex" || props.postType === "milestone" || props.postType === "meal" ? (
        <VitalInput
          label={props.postType === "meal" ? "Meal Headline" : "Flex Card Headline"}
          value={props.cardMetric}
          onChangeText={props.onChangeCardMetric}
        />
      ) : null}

      <VitalInput
        label="Caption"
        placeholder="Share your workout, meal reflection, or calm win..."
        value={props.caption}
        onChangeText={props.onChangeCaption}
        multiline
      />

      <View style={styles.chipRow}>
        <VitalButton
          testID="composer-attach-photo"
          label="Attach Snapshot"
          variant="secondary"
          compact
          loading={props.uploadingMedia}
          icon={<Camera size={16} color={palette.textPrimary} />}
          onPress={() => props.onAttachMedia("image")}
        />
        <VitalButton
          testID="composer-attach-clip"
          label="Attach Clip"
          variant="secondary"
          compact
          loading={props.uploadingMedia}
          icon={<Video size={16} color={palette.textPrimary} />}
          onPress={() => props.onAttachMedia("video")}
        />
      </View>

      {props.attachedMedia ? (
        <View style={styles.attachedRow}>
          <Badge
            tone="lime"
            label={`Attached ${props.attachedMedia.media_type === "video" ? "Clip" : "Snapshot"}`}
          />
          <VitalButton label="Remove" variant="ghost" compact onPress={props.onRemoveMedia} />
        </View>
      ) : null}

      {props.postType === "meal" ? (
        <Toggle
          testID="composer-macros-toggle"
          label="Show macros on this meal post"
          subtitle="Macros stay hidden by default to keep Pulse supportive."
          value={props.macrosVisible}
          onValueChange={props.onChangeMacrosVisible}
        />
      ) : null}

      {showBlurOption ? (
        <Toggle
          testID="composer-blur-toggle"
          label="Blur preview until tapped"
          subtitle="On by default for progress photos so viewers choose to view."
          value={props.blurPreview}
          onValueChange={props.onChangeBlurPreview}
        />
      ) : null}

      <View style={styles.chipRow}>
        {(["friends", "public", "private"] as const).map((v) => {
          const active = props.visibility === v;
          return (
            <Pressable
              key={v}
              onPress={() => props.onSelectVisibility(v)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                { backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "600" },
                ]}
              >
                Visibility: {formatVisibility(v)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <VitalButton
        testID="composer-publish-btn"
        label="Publish"
        loading={props.publishing}
        onPress={props.onPublish}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  attachedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
