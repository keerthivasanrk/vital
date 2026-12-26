import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import LottieView from "lottie-react-native";
import { Sparkles } from "lucide-react-native";
import vitaOrbAnimation from "@/src/assets/lottie/vita-orb.json";
import { useTheme } from "@/src/context/ThemeContext";

export type VitaOrbState = "idle" | "listening" | "thinking" | "speaking";

export interface VitaOrbProps {
  readonly state?: VitaOrbState;
  readonly size?: number;
  readonly showLottie?: boolean;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
}

interface OrbStateSpec {
  readonly label: string;
  readonly lottieSpeed: number;
  readonly coreBase: number;
  readonly corePulseTo?: number;
  readonly coreMs?: number;
  readonly ringScale?: readonly [number, number];
  readonly ringOpacity?: readonly [number, number];
  readonly ringMs?: number;
  readonly rotateMs?: number;
}

const ORB_SPECS: Readonly<Record<VitaOrbState, OrbStateSpec>> = {
  idle: { label: "VITA orb ready", lottieSpeed: 0.85, coreBase: 1, corePulseTo: 1.05, coreMs: 1800 },
  listening: { label: "VITA orb listening", lottieSpeed: 1.05, coreBase: 1.03, ringScale: [1.02, 1.24], ringOpacity: [0.85, 0.25], ringMs: 900 },
  thinking: { label: "VITA orb thinking", lottieSpeed: 1.35, coreBase: 0.98, ringScale: [1.16, 1.16], ringOpacity: [0.9, 0.4], ringMs: 750, rotateMs: 1600 },
  speaking: { label: "VITA orb speaking", lottieSpeed: 1.2, coreBase: 1, corePulseTo: 1.08, coreMs: 680, ringScale: [1.04, 1.32], ringOpacity: [0.65, 0.15], ringMs: 680 },
};

function pulseRange(from: number, to: number, duration: number) {
  const ease = { duration, easing: Easing.inOut(Easing.ease) };
  return withRepeat(withSequence(withTiming(to, ease), withTiming(from, ease)), -1, false);
}

export function VitaOrb({ state = "idle", size = 56, showLottie = true, testID = "vita-orb", accessibilityLabel }: VitaOrbProps) {
  const { palette, reducedMotion } = useTheme();
  const coreScale = useSharedValue(1);
  const ringScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0);
  const ringRotation = useSharedValue(0);
  const spec = ORB_SPECS[state];

  useEffect(() => {
    const shared = [coreScale, ringScale, ringOpacity, ringRotation];
    shared.forEach((sv) => cancelAnimation(sv));
    if (reducedMotion) {
      coreScale.set(1);
      ringRotation.set(0);
      ringScale.set(state === "idle" ? 1 : 1.14);
      ringOpacity.set(state === "idle" ? 0 : 0.55);
      return;
    }
    coreScale.set(spec.corePulseTo && spec.coreMs ? pulseRange(spec.coreBase, spec.corePulseTo, spec.coreMs) : spec.coreBase);
    ringScale.set(spec.ringScale && spec.ringMs ? pulseRange(spec.ringScale[0], spec.ringScale[1], spec.ringMs) : 1);
    ringOpacity.set(spec.ringOpacity && spec.ringMs ? pulseRange(spec.ringOpacity[0], spec.ringOpacity[1], spec.ringMs) : 0);
    ringRotation.set(spec.rotateMs ? withRepeat(withTiming(360, { duration: spec.rotateMs, easing: Easing.linear }), -1, false) : 0);
    return () => shared.forEach((sv) => cancelAnimation(sv));
  }, [coreScale, reducedMotion, ringOpacity, ringRotation, ringScale, spec, state]);

  const coreStyle = useAnimatedStyle(() => ({ transform: [{ scale: coreScale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.get(),
    transform: [{ scale: ringScale.get() }, { rotate: `${ringRotation.get()}deg` }],
  }));

  const orbBg = palette.mode === "dark" ? "#A99AFF" : palette.accentAI;
  const iconInk = palette.mode === "dark" ? "#0A1017" : "#FFFFFF";
  const ringBorder = state === "thinking" ? palette.accentAI : palette.accentCyan;
  const ringFill = state === "listening" ? palette.accentAISoft : state === "speaking" ? palette.accentCyanSoft : "transparent";
  const radius = size / 2;
  const lottieSize = Math.round(size * 1.15);

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? spec.label}
      accessibilityState={{ busy: state === "thinking" }}
      accessibilityValue={{ text: state }}
      style={[styles.wrapper, { width: size, height: size }]}
    >
      <Animated.View
        testID={`${testID}-ring`}
        pointerEvents="none"
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: ringBorder,
            borderWidth: state === "idle" ? 0 : state === "speaking" ? 2 : 2.5,
            borderStyle: state === "thinking" ? "dashed" : "solid",
            backgroundColor: ringFill,
          },
          ringStyle,
        ]}
      />
      <Animated.View testID={`${testID}-core`} style={[styles.core, { width: size, height: size, borderRadius: radius, backgroundColor: orbBg }, coreStyle]}>
        {showLottie ? (
          <View style={[styles.lottieClip, { borderRadius: radius }]} pointerEvents="none">
            <LottieView
              testID={`${testID}-lottie`}
              source={vitaOrbAnimation}
              autoPlay={!reducedMotion}
              loop={!reducedMotion}
              progress={reducedMotion ? 0.5 : undefined}
              speed={spec.lottieSpeed}
              style={{ width: lottieSize, height: lottieSize, opacity: 0.45 }}
            />
          </View>
        ) : null}
        <Sparkles size={Math.max(16, Math.round(size * 0.4))} color={iconInk} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: "center", justifyContent: "center", position: "relative" },
  ring: { position: "absolute", top: 0, left: 0 },
  core: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  lottieClip: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
