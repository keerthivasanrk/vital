import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Image as ExpoImage } from "expo-image";
import { Skeleton } from "@/src/components/ui/Skeleton";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { AURA_FONTS, RADII } from "@/src/theme/tokens";

export interface AvatarProps {
  readonly uri?: string | null;
  readonly name: string;
  readonly size?: number;
  readonly rhythmDays?: number;
  readonly rhythmProgress?: number;
  readonly showBadge?: boolean;
  readonly badgeColor?: string;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly focused?: boolean;
  readonly testID?: string;
}

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "V";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
}

function resolveRhythmProgress(rhythmDays?: number, rhythmProgress?: number): number | null {
  if (rhythmProgress !== undefined && Number.isFinite(rhythmProgress)) {
    return clampUnit(rhythmProgress);
  }
  if (rhythmDays !== undefined && Number.isFinite(rhythmDays) && rhythmDays > 0) {
    return clampUnit(rhythmDays / 7);
  }
  return null;
}

export function Avatar({
  uri,
  name,
  size = 48,
  rhythmDays,
  rhythmProgress,
  showBadge = false,
  badgeColor,
  onPress,
  disabled = false,
  loading = false,
  focused = false,
  testID,
}: AvatarProps) {
  const { palette } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [internalFocused, setInternalFocused] = useState(false);

  const safeSize = Math.max(24, Math.round(Number.isFinite(size) ? size : 48));
  const ringRatio = resolveRhythmProgress(rhythmDays, rhythmProgress);
  const hasRing = ringRatio !== null;
  const ringStroke = hasRing ? Math.max(2.5, Math.round(safeSize * 0.065)) : 0;
  const ringGap = hasRing ? Math.max(2, Math.round(safeSize * 0.05)) : 0;
  const outerSize = safeSize + (ringStroke + ringGap) * 2;
  const center = outerSize / 2;
  const radius = Math.max(4, (outerSize - ringStroke) / 2);
  const circumference = 2 * Math.PI * radius;

  const cleanUri = typeof uri === "string" && uri.trim().length > 0 ? uri.trim() : null;
  const showImage = cleanUri !== null && failedUri !== cleanUri;
  const isBlocked = disabled || loading;
  const isFocused = focused || internalFocused;

  const initials = getInitials(name);
  const badgeSize = Math.max(10, Math.round(safeSize * 0.24));
  const fontSize = Math.max(12, Math.round(safeSize * 0.36));
  const a11yLabel =
    rhythmDays !== undefined && rhythmDays > 0 ? `${name}, ${rhythmDays} day rhythm` : name;

  const avatarContent = loading ? (
    <Skeleton variant="circle" width={outerSize} height={outerSize} />
  ) : (
    <View style={[styles.frame, { width: outerSize, height: outerSize }]}>
      {hasRing ? (
        <Svg width={outerSize} height={outerSize} style={styles.ringOverlay}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={palette.borderSubtle}
            strokeWidth={ringStroke}
            fill="none"
          />
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={palette.accentLime}
            strokeWidth={ringStroke}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - ringRatio)}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
            fill="none"
          />
        </Svg>
      ) : null}

      <View
        style={[
          styles.circle,
          {
            width: safeSize,
            height: safeSize,
            borderRadius: safeSize / 2,
            backgroundColor: palette.accentLimeSoft,
            borderColor: isFocused ? palette.accentCyan : palette.borderSubtle,
            borderWidth: isFocused ? 2 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        {showImage ? (
          <ExpoImage
            testID={testID ? `${testID}-image` : undefined}
            source={{ uri: cleanUri }}
            contentFit="cover"
            onError={() => setFailedUri(cleanUri)}
            accessibilityLabel={name}
            style={{ width: safeSize, height: safeSize, borderRadius: safeSize / 2 }}
          />
        ) : (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.initials, { fontSize, color: palette.accentLimeText }]}
          >
            {initials}
          </Text>
        )}
      </View>

      {showBadge ? (
        <View
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: badgeColor ?? palette.accentLime,
              borderColor: palette.background,
            },
          ]}
        />
      ) : null}
    </View>
  );

  const hitSize = Math.max(44, outerSize);

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="image"
        accessibilityLabel={a11yLabel}
        accessibilityState={{ disabled, busy: loading }}
        style={[
          styles.wrap,
          { minWidth: outerSize, minHeight: outerSize, borderRadius: RADII.pill, opacity: disabled ? 0.48 : 1 },
        ]}
      >
        {avatarContent}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (isBlocked) return;
        triggerHaptic("light");
        onPress();
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [
        styles.wrap,
        {
          minWidth: hitSize,
          minHeight: hitSize,
          borderRadius: RADII.pill,
          borderColor: isFocused ? palette.accentCyan : "transparent",
          borderWidth: isFocused ? 2 : 0,
          opacity: disabled ? 0.48 : pressed && !isBlocked ? 0.82 : 1,
        },
      ]}
    >
      {avatarContent}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  frame: { alignItems: "center", justifyContent: "center", position: "relative" },
  ringOverlay: { position: "absolute", top: 0, left: 0 },
  circle: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  initials: { fontFamily: AURA_FONTS.displayBold, fontWeight: "700", textAlign: "center" },
  badge: { position: "absolute", right: 0, bottom: 0, borderWidth: 2 },
});
