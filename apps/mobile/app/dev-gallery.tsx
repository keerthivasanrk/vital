import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { GalleryCommsSection } from "@/src/components/dev-gallery/GalleryCommsSection";
import { GalleryControlsSection } from "@/src/components/dev-gallery/GalleryControlsSection";
import { GalleryDataSection } from "@/src/components/dev-gallery/GalleryDataSection";
import { GalleryInputsSection } from "@/src/components/dev-gallery/GalleryInputsSection";
import type { GalleryStateFilter } from "@/src/components/dev-gallery/galleryTypes";
import {
  CollapsingHeader,
  IconButton,
  SecondaryButton,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function DevGalleryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [previewFont200, setPreviewFont200] = useState(false);
  const [activeStateFilter, setActiveStateFilter] =
    useState<GalleryStateFilter>("all");
  const [sheetVisible, setSheetVisible] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  const handleBack = () => {
    if (typeof router.canGoBack === "function" && !router.canGoBack()) {
      router.replace("/(tabs)");
      return;
    }
    router.back();
  };

  if (!__DEV__) {
    return (
      <View
        style={[
          styles.guardContainer,
          { backgroundColor: palette.background, padding: SPACING.xl },
        ]}
      >
        <Text
          style={[
            TYPE.h3,
            { color: palette.textPrimary, textAlign: "center" },
          ]}
        >
          Available in development builds only
        </Text>
        <Text
          style={[
            TYPE.secondary,
            { color: palette.textSecondary, textAlign: "center" },
          ]}
        >
          The Aura Component Gallery is disabled outside development builds.
        </Text>
        <SecondaryButton label="Back" onPress={handleBack} />
      </View>
    );
  }

  const fontScaleMultiplier: 1 | 2 = previewFont200 ? 2 : 1;

  return (
    <CollapsingHeader
      testID="dev-gallery-header"
      title="Aura Component Gallery"
      subtitle="Tokens, component states & 200% font preview"
      leftAction={
        <IconButton
          accessibilityLabel="Back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={handleBack}
        />
      }
    >
      <View
        style={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + SPACING.xxl, 48) },
        ]}
      >
        <GalleryControlsSection
          fontScaleMultiplier={fontScaleMultiplier}
          activeStateFilter={activeStateFilter}
          previewFont200={previewFont200}
          onToggleFont200={setPreviewFont200}
          onSelectStateFilter={setActiveStateFilter}
          sheetVisible={sheetVisible}
          onOpenSheet={() => setSheetVisible(true)}
          onCloseSheet={() => setSheetVisible(false)}
          modalVisible={modalVisible}
          onOpenModal={() => setModalVisible(true)}
          onCloseModal={() => setModalVisible(false)}
        />
        <GalleryInputsSection
          fontScaleMultiplier={fontScaleMultiplier}
          activeStateFilter={activeStateFilter}
        />
        <GalleryDataSection
          fontScaleMultiplier={fontScaleMultiplier}
          activeStateFilter={activeStateFilter}
        />
        <GalleryCommsSection
          fontScaleMultiplier={fontScaleMultiplier}
          activeStateFilter={activeStateFilter}
        />
      </View>
    </CollapsingHeader>
  );
}

const styles = StyleSheet.create({
  guardContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.md,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    gap: SPACING.xxl,
  },
});
