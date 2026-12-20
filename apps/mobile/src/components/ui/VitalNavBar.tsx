import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Flame, Home, MessageCircle, Sparkles, User } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface VitalNavBarProps {
  state: { index: number; routes: Array<{ key: string; name: string }> };
  navigateToTab?: (routeKey: string) => void;
  navigation?: { navigate: (name: string) => void };
}

export function VitalNavBar({ state, navigateToTab, navigation }: VitalNavBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { palette } = useTheme();

  const items: Array<{ routeName: string; label: string; icon: (c: string) => React.ReactNode }> = [
    { routeName: "index", label: "Today", icon: (c) => <Home size={20} color={c} /> },
    { routeName: "inbox", label: "Inbox", icon: (c) => <MessageCircle size={20} color={c} /> },
    { routeName: "__vita__", label: "VITA", icon: (c) => <Sparkles size={22} color={c} /> },
    { routeName: "pulse", label: "Pulse", icon: (c) => <Flame size={20} color={c} /> },
    { routeName: "you", label: "You", icon: (c) => <User size={20} color={c} /> },
  ];

  const activeRouteName = state.routes[state.index]?.name;

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingBottom: Math.max(insets.bottom, Platform.OS === "ios" ? 16 : 10),
          backgroundColor: palette.surface,
          borderTopColor: palette.borderSubtle,
        },
      ]}
    >
      <View style={styles.bar}>
        {items.map((item) => {
          if (item.routeName === "__vita__") {
            return (
              <Pressable
                key="vita-center"
                onPress={() => {
                  triggerHaptic("medium");
                  router.push("/vita");
                }}
                accessibilityRole="button"
                accessibilityLabel="Open VITA AI Coach"
                style={({ pressed }) => [
                  styles.aiButton,
                  {
                    backgroundColor: palette.accentAI,
                    shadowColor: palette.accentAI,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                ]}
              >
                <Sparkles size={22} color="#0A1017" />
              </Pressable>
            );
          }

          const isActive = activeRouteName === item.routeName;
          const color = isActive ? palette.accentLime : palette.textSecondary;
          const targetRoute = state.routes.find((r) => r.name === item.routeName);

          return (
            <Pressable
              key={item.routeName}
              onPress={() => {
                triggerHaptic("light");
                if (navigateToTab && targetRoute) {
                  navigateToTab(targetRoute.key);
                } else {
                  navigation?.navigate(item.routeName);
                }
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={styles.tabItem}
            >
              <View
                style={[
                  styles.iconPill,
                  isActive ? { backgroundColor: palette.accentLimeSoft } : undefined,
                ]}
              >
                {item.icon(color)}
              </View>
              <Text
                style={[
                  TYPE.caption,
                  {
                    color,
                    fontSize: 11,
                    fontWeight: isActive ? "700" : "500",
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  tabItem: {
    minWidth: 56,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  iconPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  aiButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: -22,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
});
