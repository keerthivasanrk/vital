import React, { useMemo } from "react";
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import {
  AuraIllustration,
  Badge,
  Card,
  type IllustrationKind,
  SecondaryButton,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { i18n } from "@/src/lib/i18n";
import { type AuraDomain, RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface WelcomeSlideSpec {
  readonly id: string;
  readonly domain: AuraDomain;
  readonly illustration: IllustrationKind;
  readonly badgeTone: "lime" | "cyan" | "ai";
  readonly titleKey: string;
  readonly bodyKey: string;
  readonly highlightKey: string;
}

export const WELCOME_SLIDES: readonly WelcomeSlideSpec[] = [
  {
    id: "rhythm",
    domain: "vita",
    illustration: "celebration",
    badgeTone: "lime",
    titleKey: "welcome.slide1Title",
    bodyKey: "welcome.slide1Body",
    highlightKey: "welcome.slide1Highlight",
  },
  {
    id: "science",
    domain: "fuel",
    illustration: "search",
    badgeTone: "cyan",
    titleKey: "welcome.slide2Title",
    bodyKey: "welcome.slide2Body",
    highlightKey: "welcome.slide2Highlight",
  },
  {
    id: "privacy",
    domain: "flow",
    illustration: "community",
    badgeTone: "ai",
    titleKey: "welcome.slide3Title",
    bodyKey: "welcome.slide3Body",
    highlightKey: "welcome.slide3Highlight",
  },
] as const;

export interface WelcomeStoryProps {
  readonly activeIndex: number;
  readonly onChangeIndex: (nextIndex: number) => void;
}

export function WelcomeStory({ activeIndex, onChangeIndex }: WelcomeStoryProps) {
  const { palette } = useTheme();
  const safeIndex = Math.max(0, Math.min(WELCOME_SLIDES.length - 1, activeIndex));
  const slide = WELCOME_SLIDES[safeIndex];

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dx < -40 && safeIndex < WELCOME_SLIDES.length - 1) {
            triggerHaptic("selection");
            onChangeIndex(safeIndex + 1);
          } else if (gesture.dx > 40 && safeIndex > 0) {
            triggerHaptic("selection");
            onChangeIndex(safeIndex - 1);
          }
        },
      }),
    [onChangeIndex, safeIndex]
  );

  return (
    <View style={styles.root} {...panResponder.panHandlers}>
      <Card
        testID={`welcome-slide-${slide.id}`}
        variant="hero"
        domain={slide.domain}
        style={styles.slideCard}
      >
        <View style={styles.topMetaRow}>
          <Badge
            tone={slide.badgeTone}
            label={i18n.t("welcome.slideCounter", {
              current: safeIndex + 1,
              total: WELCOME_SLIDES.length,
            })}
          />
          <View style={styles.dotRow}>
            {WELCOME_SLIDES.map((item, idx) => {
              const active = idx === safeIndex;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    triggerHaptic("selection");
                    onChangeIndex(idx);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={i18n.t("welcome.slideCounter", {
                    current: idx + 1,
                    total: WELCOME_SLIDES.length,
                  })}
                  style={styles.dotHit}
                >
                  <View
                    style={[
                      styles.dotVisual,
                      {
                        width: active ? 22 : 8,
                        backgroundColor: active ? palette.accentLime : palette.borderSubtle,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.artworkWrap}>
          <AuraIllustration kind={slide.illustration} size={84} />
        </View>

        <View style={styles.copyBlock}>
          <Text accessibilityRole="header" style={[TYPE.h1, { color: palette.textPrimary }]}>
            {i18n.t(slide.titleKey)}
          </Text>
          <Text style={[TYPE.body, { color: palette.textSecondary }]}>
            {i18n.t(slide.bodyKey)}
          </Text>
          <View
            style={[
              styles.highlightBox,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.borderSubtle,
              },
            ]}
          >
            <Text style={[TYPE.callout, { color: palette.textPrimary }]}>
              {i18n.t(slide.highlightKey)}
            </Text>
          </View>
        </View>

        <View style={styles.navRow}>
          <SecondaryButton
            label={i18n.t("welcome.prevSlide")}
            compact
            disabled={safeIndex === 0}
            icon={<ChevronLeft size={16} color={palette.textPrimary} />}
            onPress={() => onChangeIndex(Math.max(0, safeIndex - 1))}
            style={styles.navBtn}
          />
          <SecondaryButton
            label={i18n.t("welcome.nextSlide")}
            compact
            disabled={safeIndex === WELCOME_SLIDES.length - 1}
            icon={<ChevronRight size={16} color={palette.textPrimary} />}
            onPress={() => onChangeIndex(Math.min(WELCOME_SLIDES.length - 1, safeIndex + 1))}
            style={styles.navBtn}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACING.md },
  slideCard: { gap: SPACING.lg },
  topMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  dotRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  dotHit: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dotVisual: {
    height: 8,
    borderRadius: RADII.pill,
  },
  artworkWrap: {
    alignItems: "flex-start",
    paddingVertical: SPACING.xs,
  },
  copyBlock: {
    gap: SPACING.sm,
  },
  highlightBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  navRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  navBtn: {
    flexGrow: 1,
    minWidth: 110,
  },
});
