import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import LottieView from "lottie-react-native";
import { Flame, Home, MessageCircle, Sparkles, User } from "lucide-react-native";
import vitaOrbAnimation from "@/src/assets/lottie/vita-orb.json";
import { VitaQuickActionsSheet } from "@/src/components/ui/VitaQuickActionsSheet";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { TAB_BAR_BASE_HEIGHT, useTabContentPadding } from "@/src/lib/layout";
import { MOTION_SPRINGS } from "@/src/lib/motion";
import { getAuraElevation } from "@/src/theme/aura";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export { TAB_BAR_BASE_HEIGHT, useTabContentPadding };

const VITA_ORB_BG = "#A99AFF";

const NAV_SLOTS = [
  { routeName: "index", label: "Today", Icon: Home },
  { routeName: "inbox", label: "Inbox", Icon: MessageCircle },
  { routeName: "__vita__", label: "VITA", Icon: Sparkles },
  { routeName: "pulse", label: "Pulse", Icon: Flame },
  { routeName: "you", label: "You", Icon: User },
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
      <Text style={[TYPE.caption, { color, fontSize: 11, fontWeight: isActive ? "700" : "500" }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function VitaOrbButton({ reducedMotion, onPress, onLongPress }: {
  readonly reducedMotion: boolean;
  readonly onPress: () => void;
  readonly onLongPress: () => void;
}) {
  const { palette } = useTheme();
  const breathe = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(breathe);
      breathe.set(1);
      return;
    }
    const ease = { duration: 1800, easing: Easing.inOut(Easing.ease) };
    breathe.set(withRepeat(withSequence(withTiming(1.05, ease), withTiming(1, ease)), -1, false));
    return () => cancelAnimation(breathe);
  }, [breathe, reducedMotion]);

  const breathStyle = useAnimatedStyle(() => ({ transform: [{ scale: breathe.get() }] }));

  return (
    <Animated.View style={breathStyle}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={320}
        accessibilityRole="button"
        accessibilityLabel="Open VITA AI Coach"
        accessibilityHint="Double tap to open VITA. Long press for quick actions."
        style={({ pressed }) => [
          styles.aiButton,
          getAuraElevation(palette.mode, "floating"),
          { backgroundColor: VITA_ORB_BG, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}
      >
        <View style={styles.orbLottieClip} pointerEvents="none">
          <LottieView
            source={vitaOrbAnimation}
            autoPlay={!reducedMotion}
            loop={!reducedMotion}
            progress={reducedMotion ? 0.5 : undefined}
            speed={0.85}
            style={styles.orbLottie}
          />
        </View>
        <Sparkles size={22} color="#0A1017" />
      </Pressable>
    </Animated.View>
  );
}

export function VitalNavBar({ state, navigateToTab, navigation }: VitalNavBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { palette, reducedMotion } = useTheme();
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
                    reducedMotion={reducedMotion}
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
                  label={slot.label}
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
  tabItem: { minWidth: 56, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  iconPillSlot: { paddingHorizontal: 12, paddingVertical: 4, alignItems: "center", justifyContent: "center", position: "relative" },
  iconPillBg: { ...ABS_FILL, borderRadius: RADII.pill },
  aiButton: { width: 56, height: 56, borderRadius: 28, marginTop: -22, alignItems: "center", justifyContent: "center" },
  orbLottieClip: { ...ABS_FILL, borderRadius: 28, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  orbLottie: { width: 64, height: 64, opacity: 0.45 },
});
