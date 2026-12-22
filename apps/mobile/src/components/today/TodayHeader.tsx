import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Bell, Settings } from "lucide-react-native";
import { getTimeGreeting } from "@/src/components/today/todayHelpers";
import { Avatar } from "@/src/components/ui/Avatar";
import { IconButton } from "@/src/components/ui/Button";
import { CollapsingHeader } from "@/src/components/ui/CollapsingHeader";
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
  const firstName = displayName.trim().split(/\s+/)[0] || "Athlete";

  return (
    <CollapsingHeader
      testID="today-collapsing-header"
      title={`${getTimeGreeting()}, ${firstName}`}
      subtitle={
        isRestDay ? "Planned recovery protects consistency." : "Steadiness builds over time."
      }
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
            accessibilityLabel="Account Centre"
            icon={<Settings size={18} color={palette.textPrimary} />}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  bellWrap: { position: "relative" },
  unreadBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: { fontSize: 10, lineHeight: 12, fontWeight: "700" },
});
