import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle, useSharedValue, withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import { Flame, Home, MessageCircle, Sparkles, User } from "lucide-react-native";
import { VitaOrb } from "@/src/components/ui/VitaOrb";
import { VitaQuickActionsSheet } from "@/src/components/ui/VitaQuickActionsSheet";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { TAB_BAR_BASE_HEIGHT, useTabContentPadding } from "@/src/lib/layout";
import { MOTION_SPRINGS } from "@/src/lib/motion";
import { getAuraElevation } from "@/src/theme/aura";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export { TAB_BAR_BASE_HEIGHT, useTabContentPadding };

const NAV_SLOTS = [
  { routeName: "index", labelKey: "tabs.today", Icon: Home },
  { routeName: "inbox", labelKey: "tabs.inbox", Icon: MessageCircle },
  { routeName: "__vita__", labelKey: "tabs.vita", Icon: Sparkles },
  { routeName: "pulse", labelKey: "tabs.pulse", Icon: Flame },
  { routeName: "you", labelKey: "tabs.you", Icon: User },
] as const;

export interface VitalNavBarProps {
  readonly state: { readonly index: number; readonly routes: readonly { readonly key: string; readonly name: string }[] };
  readonly navigateToTab?: (routeKey: string) => void;
  readonly navigation?: { readonly navigate: (name: string) => void };
}

interface NavTabItemProps {
  readonly label: string;
  readonly isActive: boolean;
  readonly reducedMotion: boolean;
  readonly Icon: typeof Home;
  readonly onPress: () => void;
}

function NavTabItem({ label, isActive, reducedMotion, Icon, onPress }: NavTabItemProps) {
  const { palette } = useTheme();
  const pillProgress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    const target = isActive ? 1 : 0;
    pillProgress.set(reducedMotion ? target : withSpring(target, MOTION_SPRINGS.snappy));
  }, [isActive, pillProgress, reducedMotion]);

  const pillStyle = useAnimatedStyle(() => {
    const v = pillProgress.get();
    return { opacity: v, transform: [{ scale: 0.86 + 0.14 * v }] };
  });

  const color = isActive ? palette.accentLimeText : palette.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      style={styles.tabItem}
    >
      <View style={styles.iconPillSlot}>
        <Animated.View
          pointerEvents="none"
          style={[styles.iconPillBg, { backgroundColor: palette.accentLimeSoft }, pillStyle]}
        />
        <Icon size={20} color={color} />
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={1.35}
        style={[
          TYPE.caption,
          styles.tabLabel,
          { color, fontSize: 11, fontWeight: isActive ? "700" : "500" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function VitaOrbButton({ label, onPress, onLongPress }: {
  readonly label: string;
  readonly onPress: () => void;
  readonly onLongPress: () => void;
}) {
  const { palette } = useTheme();
  const orbSurface = palette.mode === "dark" ? "#A99AFF" : palette.accentAI;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Double tap to open VITA. Long press for quick actions."
      style={({ pressed }) => [
        styles.aiButton,
        getAuraElevation(palette.mode, "floating"),
        { backgroundColor: orbSurface, transform: [{ scale: pressed ? 0.94 : 1 }] },
      ]}
    >
      <VitaOrb state="idle" size={56} showLottie testID="nav-vita-orb" />
    </Pressable>
  );
}

export function VitalNavBar({ state, navigateToTab, navigation }: VitalNavBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { palette, reducedMotion } = useTheme();
  const { t } = useLocale();
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  const activeRouteName = state.routes[state.index]?.name;
  const fallbackBg = palette.mode === "dark" ? "rgba(17,25,35,0.82)" : "rgba(255,255,255,0.86)";
  const paddingBottom = Math.max(insets.bottom, Platform.OS === "ios" ? 16 : 10);

  return (
    <>
      <View style={styles.outer}>
        <View style={styles.fadeOverlay} pointerEvents="none">
          <Svg width="100%" height="24" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="vitalNavFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={palette.background} stopOpacity="0" />
                <Stop offset="1" stopColor={palette.background} stopOpacity="0.96" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="24" fill="url(#vitalNavFade)" />
          </Svg>
        </View>

        <View
          style={[
            styles.wrapper,
            { paddingBottom, backgroundColor: fallbackBg, borderTopColor: palette.borderSubtle },
          ]}
        >
          <View style={styles.blurClip} pointerEvents="none">
            <BlurView intensity={palette.mode === "dark" ? 42 : 55} tint={palette.mode} style={styles.fill} />
          </View>
          <View style={styles.bar}>
            {NAV_SLOTS.map((slot) => {
              if (slot.routeName === "__vita__") {
                return (
                  <VitaOrbButton
                    key="vita-center"
                    label={t("tabs.openVitaCoach")}
                    onPress={() => {
                      triggerHaptic("medium");
                      router.push("/vita");
                    }}
                    onLongPress={() => {
                      triggerHaptic("medium");
                      setQuickActionsOpen(true);
                    }}
                  />
                );
              }
              const targetRoute = state.routes.find((r) => r.name === slot.routeName);
              return (
                <NavTabItem
                  key={slot.routeName}
                  label={t(slot.labelKey)}
                  isActive={activeRouteName === slot.routeName}
                  reducedMotion={reducedMotion}
                  Icon={slot.Icon}
                  onPress={() => {
                    triggerHaptic("light");
                    if (navigateToTab && targetRoute) navigateToTab(targetRoute.key);
                    else navigation?.navigate(slot.routeName);
                  }}
                />
              );
            })}
          </View>
        </View>
      </View>

      <VitaQuickActionsSheet visible={quickActionsOpen} onClose={() => setQuickActionsOpen(false)} />
    </>
  );
}

const ABS_FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
const TOP_RADIUS = { borderTopLeftRadius: RADII.xl, borderTopRightRadius: RADII.xl } as const;

const styles = StyleSheet.create({
  outer: { position: "relative" },
  fadeOverlay: { position: "absolute", top: -24, left: 0, right: 0, height: 24 },
  wrapper: {
    ...TOP_RADIUS,
    minHeight: TAB_BAR_BASE_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  blurClip: { ...ABS_FILL, ...TOP_RADIUS, overflow: "hidden" },
  fill: { flex: 1 },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-around" },
  tabItem: {
    flex: 1,
    minWidth: 52,
    minHeight: 48,
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabLabel: { maxWidth: "100%", textAlign: "center" },
  iconPillSlot: { paddingHorizontal: 12, paddingVertical: 4, alignItems: "center", justifyContent: "center", position: "relative" },
  iconPillBg: { ...ABS_FILL, borderRadius: RADII.pill },
  aiButton: { width: 56, height: 56, borderRadius: 28, marginTop: -22, alignItems: "center", justifyContent: "center" },
});
