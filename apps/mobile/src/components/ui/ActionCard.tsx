import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { AlertCircle, X } from "lucide-react-native";
import { Badge, type BadgeTone } from "@/src/components/ui/Badge";
import { IconButton, PrimaryButton, SecondaryButton } from "@/src/components/ui/Button";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type AuraDomain,
  getAuraDomainTokens,
  getAuraElevation,
  RADII,
  SPACING,
  TYPE,
} from "@/src/theme/tokens";

export interface ActionCardProps {
  readonly title: string;
  readonly description: string;
  readonly category?: string;
  readonly domain?: AuraDomain;
  readonly badgeLabel?: string;
  readonly primaryLabel: string;
  readonly onPrimary: () => void;
  readonly secondaryLabel?: string;
  readonly onSecondary?: () => void;
  readonly dismissLabel?: string;
  readonly onDismiss?: () => void;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly testID?: string;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled Aura domain: ${String(value)}`);
}

function resolveBadgeTone(domain?: AuraDomain): BadgeTone {
  if (!domain) return "neutral";
  switch (domain) {
    case "fuel":
      return "lime";
    case "flow":
      return "cyan";
    case "train":
      return "warning";
    case "rest":
      return "info";
    case "vita":
      return "ai";
    default:
      return assertNever(domain);
  }
}

export function ActionCard({
  title,
  description,
  category,
  domain,
  badgeLabel,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  dismissLabel = "Dismiss",
  onDismiss,
  loading = false,
  disabled = false,
  error,
  focused = false,
  testID,
}: ActionCardProps) {
  const { palette } = useTheme();
  const elevation = getAuraElevation(palette.mode, "elevated");
  const domainTokens = domain ? getAuraDomainTokens(palette.mode, domain) : null;
  const errorText = error?.trim() ? error.trim() : null;
  const hasError = Boolean(errorText);
  const isBlocked = disabled || loading;

  const cardBorder = focused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : elevation.borderColor ?? palette.borderSubtle;

  return (
    <View
      testID={testID}
      accessibilityState={{ disabled, busy: loading }}
      style={[
        elevation,
        styles.card,
        {
          backgroundColor: hasError ? palette.errorSoft : palette.surfaceElevated,
          borderColor: cardBorder,
          borderWidth: focused || hasError ? 2 : 1,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {domainTokens && !hasError ? (
        <>
          <View
            pointerEvents="none"
            style={[styles.domainTint, { backgroundColor: domainTokens.soft, opacity: 0.35 }]}
          />
          <View pointerEvents="none" style={[styles.domainRail, { backgroundColor: domainTokens.accent }]} />
        </>
      ) : null}

      {category || badgeLabel || onDismiss ? (
        <View style={styles.headerRow}>
          <View style={styles.headerMeta}>
            {category ? (
              <Text
                style={[
                  TYPE.caption,
                  styles.categoryText,
                  { color: domainTokens ? domainTokens.accent : palette.textSecondary },
                ]}
              >
                {category.toUpperCase()}
              </Text>
            ) : null}
            {badgeLabel ? <Badge label={badgeLabel} tone={resolveBadgeTone(domain)} /> : null}
          </View>
          {onDismiss ? (
            <IconButton
              variant="ghost"
              size={44}
              disabled={isBlocked}
              onPress={onDismiss}
              accessibilityLabel={dismissLabel}
              icon={<X size={18} color={palette.textSecondary} />}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.copyBlock}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{title}</Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{description}</Text>
      </View>

      {errorText ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorBanner, { backgroundColor: palette.surface, borderColor: palette.error }]}
        >
          <AlertCircle size={16} color={palette.errorText} />
          <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>{errorText}</Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <PrimaryButton
          label={primaryLabel}
          onPress={onPrimary}
          compact
          loading={loading}
          disabled={disabled}
        />
        {secondaryLabel && onSecondary ? (
          <SecondaryButton
            label={secondaryLabel}
            onPress={onSecondary}
            compact
            disabled={isBlocked}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.lg, padding: SPACING.lg, gap: SPACING.md, overflow: "hidden", position: "relative" },
  domainTint: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  domainRail: { position: "absolute", top: 12, bottom: 12, left: 0, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  headerMeta: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACING.xs + 2 },
  categoryText: { fontWeight: "700", letterSpacing: 0.7, flexShrink: 1 },
  copyBlock: { gap: SPACING.xs },
  errorBanner: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.xs + 2, borderRadius: RADII.md, borderWidth: 1, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  errorText: { flex: 1, fontWeight: "600" },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});