import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Bell, Settings } from "lucide-react-native";
import { Avatar } from "@/src/components/ui/Avatar";
import { IconButton } from "@/src/components/ui/Button";
import { CollapsingHeader } from "@/src/components/ui/CollapsingHeader";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayHeaderProps {
  readonly displayName: string;
  readonly primaryStreak: number;
  readonly isRestDay: boolean;
  readonly unreadCount: number;
  readonly scrollY: SharedValue<number>;
  readonly onOpenProfile: () => void;
  readonly onOpenNotifications: () => void;
  readonly onOpenAccountCentre: () => void;
}

export function TodayHeader({
  displayName,
  primaryStreak,
  isRestDay,
  unreadCount,
  scrollY,
  onOpenProfile,
  onOpenNotifications,
  onOpenAccountCentre,
}: TodayHeaderProps) {
  const { palette } = useTheme();
  const { t } = useLocale();
  const firstName = displayName.trim().split(/\s+/)[0] || "Athlete";
  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t("today.greetingMorning")
      : hour < 17
        ? t("today.greetingAfternoon")
        : t("today.greetingEvening");

  return (
    <CollapsingHeader
      testID="today-collapsing-header"
      title={`${greeting}, ${firstName}`}
      subtitle={isRestDay ? t("today.restSubtitle") : t("today.steadySubtitle")}
      scrollY={scrollY}
      leftAction={
        <Avatar
          testID="today-header-avatar"
          name={displayName}
          size={36}
          rhythmDays={primaryStreak > 0 ? primaryStreak : undefined}
          onPress={onOpenProfile}
        />
      }
      rightActions={
        <View style={styles.headerActions}>
          <View style={styles.bellWrap}>
            <IconButton
              testID="today-notifications-btn"
              variant="secondary"
              size={44}
              onPress={onOpenNotifications}
              accessibilityLabel={
                unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
              }
              icon={<Bell size={18} color={palette.textPrimary} />}
            />
            {unreadCount > 0 ? (
              <View
                pointerEvents="none"
                style={[styles.unreadBadge, { backgroundColor: palette.accentLime }]}
              >
                <Text
                  maxFontSizeMultiplier={1.4}
                  style={[
                    TYPE.caption,
                    TABULAR_NUMS,
                    styles.unreadText,
                    { color: palette.accentLimeInk },
                  ]}
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Text>
              </View>
            ) : null}
          </View>
          <IconButton
            testID="today-settings-btn"
            variant="secondary"
            size={44}
            onPress={onOpenAccountCentre}
            accessibilityLabel={t("today.accountCentreTitle")}
            icon={<Settings size={18} color={palette.textPrimary} />}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
    flexShrink: 1,
  },
  bellWrap: { position: "relative" },
  unreadBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    minHeight: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: { fontSize: 10, lineHeight: 12, fontWeight: "700" },
});
