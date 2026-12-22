import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { Badge, type BadgeTone } from "@/src/components/ui/Badge";
import { useTheme } from "@/src/context/ThemeContext";
import { formatXPDelta } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  type AuraDomain,
  getAuraDomainTokens,
  getAuraElevation,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPE,
} from "@/src/theme/tokens";

export type TimelineItemBucket = "now" | "next" | "later" | "done";
export type TimelineItemStatus = "upcoming" | "due" | "overdue" | "skipped" | "adapted" | "done";

export interface TimelineItemProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly timeLabel?: string;
  readonly domain?: AuraDomain;
  readonly bucket?: TimelineItemBucket;
  readonly status: TimelineItemStatus;
  readonly xp?: number;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly onAdapt?: () => void;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface StatusMeta {
  readonly label: string;
  readonly tone: BadgeTone;
}

const STATUS_META: Readonly<Record<TimelineItemStatus, StatusMeta>> = {
  upcoming: { label: "Upcoming", tone: "neutral" },
  due: { label: "Due now", tone: "lime" },
  overdue: { label: "Still open", tone: "warning" },
  skipped: { label: "Skipped", tone: "neutral" },
  adapted: { label: "Adapted", tone: "ai" },
  done: { label: "Done", tone: "success" },
};

interface ActionBtnProps {
  readonly label: string;
  readonly a11yLabel: string;
  readonly primary: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function TimelineActionBtn({ label, a11yLabel, primary, disabled, onPress }: ActionBtnProps) {
  const { palette } = useTheme();
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        if (disabled) return;
        triggerHaptic(primary ? "light" : "selection");
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.actionBtn,
        primary
          ? { backgroundColor: palette.accentLime }
          : { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle, borderWidth: 1 },
        pressed && !disabled ? { opacity: 0.8 } : undefined,
      ]}
    >
      <Text
        style={[
          TYPE.caption,
          { color: primary ? palette.accentLimeInk : palette.textPrimary, fontWeight: primary ? "700" : "600" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TimelineItem({
  title, subtitle, timeLabel, domain, bucket, status, xp, actionLabel,
  onAction, onAdapt, onPress, disabled = false, loading = false, error,
  focused = false, testID, style,
}: TimelineItemProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const isDone = status === "done";
  const isClosed = isDone || status === "skipped" || bucket === "done";
  const isBlocked = disabled || loading;
  const isFocused = focused || internalFocused;
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const hasError = errorMessage !== null;

  const statusMeta = STATUS_META[status];
  const domainTokens = domain ? getAuraDomainTokens(palette.mode, domain) : null;
  const domainAccent = domainTokens ? domainTokens.accent : palette.accentLimeText;
  const elevation = getAuraElevation(palette.mode, bucket === "now" ? "elevated" : "card");
  const backgroundColor = hasError
    ? palette.errorSoft
    : isClosed
      ? palette.surfaceMuted
      : bucket === "now"
        ? palette.surfaceElevated
        : palette.surface;
  const borderColor = isFocused ? palette.accentCyan : hasError ? palette.error : elevation.borderColor;
  const borderWidth = isFocused || hasError ? 1.5 : elevation.borderWidth ?? 1;

  const infoContent = (
    <View style={styles.infoWrap}>
      <View style={styles.metaRow}>
        <View style={[styles.domainDot, { backgroundColor: hasError ? palette.error : domainAccent }]} />
        {timeLabel ? <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>{timeLabel}</Text> : null}
        <Badge label={statusMeta.label} tone={statusMeta.tone} />
        {typeof xp === "number" && xp > 0 ? (
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentLimeText, fontWeight: "700" }]}>
            {formatXPDelta(xp)}
          </Text>
        ) : null}
      </View>
      <Text
        style={[
          TYPE.bodyStrong,
          { color: isClosed ? palette.textSecondary : palette.textPrimary, textDecorationLine: isDone ? "line-through" : "none" },
        ]}
      >
        {title}
      </Text>
      {subtitle ? <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{subtitle}</Text> : null}
      {status === "overdue" && !onAdapt ? (
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>Adapt anytime</Text>
      ) : null}
    </View>
  );

  const showActions = !isClosed && (Boolean(onAdapt) || Boolean(actionLabel && onAction));

  return (
    <View
      testID={testID}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={[elevation, styles.card, { backgroundColor, borderColor, borderWidth, opacity: disabled ? 0.48 : 1 }, style]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.domainRail,
          { backgroundColor: hasError ? palette.error : isClosed ? palette.borderSubtle : domainAccent },
        ]}
      />
      <View style={styles.inner}>
        <View style={styles.topRow}>
          {onPress ? (
            <Pressable
              disabled={isBlocked}
              onPress={() => {
                if (isBlocked) return;
                triggerHaptic("light");
                onPress();
              }}
              onFocus={() => setInternalFocused(true)}
              onBlur={() => setInternalFocused(false)}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${statusMeta.label}`}
              accessibilityState={{ disabled: isBlocked, busy: loading }}
              style={({ pressed }) => [styles.mainPressArea, pressed && !isBlocked ? { opacity: 0.8 } : undefined]}
            >
              {infoContent}
            </Pressable>
          ) : (
            <View style={styles.mainPressArea}>{infoContent}</View>
          )}
          {loading ? (
            <View style={styles.trailingIconSlot}>
              <ActivityIndicator size="small" color={domainAccent} />
            </View>
          ) : isDone ? (
            <View style={styles.trailingIconSlot}>
              <CheckCircle2 size={20} color={palette.successText} accessibilityLabel={`${title} done`} />
            </View>
          ) : null}
        </View>

        {showActions ? (
          <View style={styles.actionsRow}>
            {onAdapt ? (
              <TimelineActionBtn label="Adapt" a11yLabel={`Adapt ${title}`} primary={false} disabled={isBlocked} onPress={onAdapt} />
            ) : null}
            {actionLabel && onAction ? (
              <TimelineActionBtn label={actionLabel} a11yLabel={`${actionLabel} ${title}`} primary disabled={isBlocked} onPress={onAction} />
            ) : null}
          </View>
        ) : null}

        {errorMessage ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
            {errorMessage}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.lg, overflow: "hidden", position: "relative" },
  domainRail: { position: "absolute", top: 10, bottom: 10, left: 0, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  inner: { paddingVertical: SPACING.md, paddingRight: SPACING.md, paddingLeft: SPACING.lg, gap: SPACING.sm },
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm },
  mainPressArea: { flex: 1, minHeight: 44, justifyContent: "center" },
  infoWrap: { gap: SPACING.xs },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
  domainDot: { width: 8, height: 8, borderRadius: 4 },
  trailingIconSlot: { minWidth: 28, minHeight: 28, alignItems: "center", justifyContent: "center" },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
  actionBtn: { minWidth: 44, minHeight: 44, paddingHorizontal: SPACING.md, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
});
