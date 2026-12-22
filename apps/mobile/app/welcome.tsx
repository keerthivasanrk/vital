import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Sparkles } from "lucide-react-native";
import { SampleDayModal } from "@/src/components/auth/SampleDayModal";
import { WelcomeStory } from "@/src/components/auth/WelcomeStory";
import { PrimaryButton, SecondaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface WelcomeScreenProps {
  readonly onContinueToAuth?: () => void;
}

export default function WelcomeScreen({ onContinueToAuth }: WelcomeScreenProps) {
  const router = useRouter();
  const { palette } = useTheme();
  const [activeSlide, setActiveSlide] = useState(0);
  const [sampleVisible, setSampleVisible] = useState(false);

  function handleGetStarted(): void {
    if (onContinueToAuth) {
      onContinueToAuth();
      return;
    }
    router.push("/auth");
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <Sparkles size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.accentLimeText, letterSpacing: 1.4 }]}>
            {i18n.t("welcome.brandTag")}
          </Text>
        </View>

        <WelcomeStory activeIndex={activeSlide} onChangeIndex={setActiveSlide} />

        <View style={styles.ctaStack}>
          <PrimaryButton
            testID="welcome-get-started-btn"
            label={i18n.t("welcome.getStarted")}
            onPress={handleGetStarted}
          />
          <SecondaryButton
            testID="welcome-sample-day-btn"
            label={i18n.t("welcome.trySampleDay")}
            onPress={() => setSampleVisible(true)}
          />
        </View>
      </ScrollView>

      <SampleDayModal visible={sampleVisible} onClose={() => setSampleVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: SPACING.xxl,
    justifyContent: "space-between",
    gap: SPACING.xl,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs + 2,
  },
  ctaStack: {
    gap: SPACING.md,
  },
});
