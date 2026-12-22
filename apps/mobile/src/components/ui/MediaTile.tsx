import React, { useState } from "react";
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { AlertCircle, ImageOff } from "lucide-react-native";
import { Skeleton } from "@/src/components/ui/Skeleton";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { getAuraElevation, RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface MediaTileProps {
  readonly uri?: string | null;
  readonly title?: string;
  readonly subtitle?: string;
  readonly badge?: string;
  readonly aspectRatio?: number;
  readonly placeholderLabel?: string;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

function MediaPlaceholder({
  label,
  borderColor,
  textColor,
  accentColor,
}: {
  readonly label: string;
  readonly borderColor: string;
  readonly textColor: string;
  readonly accentColor: string;
}) {
  return (
    <View style={styles.placeholder}>
      <View accessible={false} style={styles.svgBackdrop}>
        <Svg width="100%" height="100%" viewBox="0 0 240 150" preserveAspectRatio="none">
          <Circle cx={196} cy={32} r={26} stroke={borderColor} strokeWidth={1.5} fill="none" />
          <Path
            d="M24 128L82 78L128 112L172 72L224 128"
            stroke={accentColor}
            strokeOpacity={0.38}
            strokeWidth={2}
            fill="none"
          />
        </Svg>
      </View>
      <ImageOff size={24} color={textColor} />
      <Text style={[TYPE.caption, styles.placeholderText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function MediaTile({
  uri,
  title,
  subtitle,
  badge,
  aspectRatio = 16 / 10,
  placeholderLabel = "No media preview",
  onPress,
  disabled = false,
  loading = false,
  error,
  focused = false,
  testID,
  style,
}: MediaTileProps) {
  const { palette } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [internalFocused, setInternalFocused] = useState(false);

  const trimmedUri = uri?.trim() ? uri.trim() : null;
  const showImage = Boolean(trimmedUri && failedUri !== trimmedUri);
  const errorText = error?.trim() ? error.trim() : null;
  const hasError = Boolean(errorText);
  const isFocused = focused || internalFocused;
  const isBlocked = disabled || loading;
  const elevation = getAuraElevation(palette.mode, "card");

  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : elevation.borderColor ?? palette.borderSubtle;

  const content = (
    <>
      <View style={[styles.mediaFrame, { aspectRatio, backgroundColor: palette.surfaceElevated }]}>
        {showImage && trimmedUri ? (
          <Image
            source={{ uri: trimmedUri }}
            contentFit="cover"
            accessible
            accessibilityRole="image"
            accessibilityLabel={title ?? placeholderLabel}
            accessibilityIgnoresInvertColors
            onError={() => setFailedUri(trimmedUri)}
            style={styles.image}
          />
        ) : (
          <MediaPlaceholder
            label={placeholderLabel}
            borderColor={palette.borderSubtle}
            textColor={palette.textSecondary}
            accentColor={palette.accentCyan}
          />
        )}

        {title || subtitle ? (
          <View pointerEvents="none" style={styles.scrimWrap}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={styles.scrimSvg}>
              <Defs>
                <LinearGradient id="vitalMediaScrim" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#0A1017" stopOpacity={0} />
                  <Stop offset="0.55" stopColor="#0A1017" stopOpacity={0.62} />
                  <Stop offset="1" stopColor="#0A1017" stopOpacity={0.9} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill="url(#vitalMediaScrim)" />
            </Svg>
            <View style={styles.captionBox}>
              {title ? <Text style={[TYPE.bodyStrong, styles.captionTitle]}>{title}</Text> : null}
              {subtitle ? <Text style={[TYPE.caption, styles.captionSub]}>{subtitle}</Text> : null}
            </View>
          </View>
        ) : null}

        {badge ? (
          <View style={styles.badgeWrap}>
            <Text style={[TYPE.caption, styles.badgeText]}>{badge}</Text>
          </View>
        ) : null}

        {loading ? (
          <View pointerEvents="none" style={styles.skeletonOverlay}>
            <Skeleton width="100%" borderRadius={0} style={styles.skeletonFill} />
          </View>
        ) : null}
      </View>

      {errorText ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorBar, { backgroundColor: palette.errorSoft, borderTopColor: palette.error }]}
        >
          <AlertCircle size={15} color={palette.errorText} />
          <Text style={[TYPE.caption, styles.errorLabel, { color: palette.errorText }]}>{errorText}</Text>
        </View>
      ) : null}
    </>
  );

  const containerStyle: StyleProp<ViewStyle> = [
    elevation,
    styles.card,
    {
      backgroundColor: palette.surface,
      borderColor,
      borderWidth: isFocused || hasError ? 2 : 1,
      opacity: disabled ? 0.45 : 1,
    },
    style,
  ];

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessibilityLabel={title ?? placeholderLabel}
        accessibilityState={{ busy: loading }}
        style={containerStyle}
      >
        {content}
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
      accessibilityLabel={title ?? placeholderLabel}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [styles.pressable, containerStyle, pressed && !isBlocked ? styles.pressed : undefined]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.lg, overflow: "hidden" },
  pressable: { minWidth: 44, minHeight: 44 },
  pressed: { opacity: 0.88 },
  mediaFrame: { width: "100%", position: "relative", overflow: "hidden", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.lg, gap: SPACING.xs },
  svgBackdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  placeholderText: { textAlign: "center" },
  scrimWrap: { position: "absolute", left: 0, right: 0, bottom: 0, minHeight: 68, justifyContent: "flex-end" },
  scrimSvg: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  captionBox: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, gap: 2 },
  captionTitle: { color: "#F5F7FA" },
  captionSub: { color: "#D6E0EB" },
  badgeWrap: { position: "absolute", top: SPACING.sm, left: SPACING.sm, paddingHorizontal: SPACING.sm + 2, paddingVertical: SPACING.xs, borderRadius: RADII.pill, backgroundColor: "rgba(10, 16, 23, 0.84)", borderWidth: 1, borderColor: "rgba(245, 247, 250, 0.22)" },
  badgeText: { color: "#F5F7FA", fontWeight: "700" },
  skeletonOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  skeletonFill: { width: "100%", height: "100%" },
  errorBar: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderTopWidth: 1 },
  errorLabel: { flex: 1, fontWeight: "600" },
});