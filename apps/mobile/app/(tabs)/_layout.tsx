import React from "react";
import { Tabs } from "expo-router";
import { VitalNavBar } from "@/src/components/ui/VitalNavBar";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";

export default function TabsLayout() {
  const { palette } = useTheme();
  const { t } = useLocale();
  return (
    <Tabs
      tabBar={(props) => <VitalNavBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabs.today") }} />
      <Tabs.Screen name="inbox" options={{ title: t("tabs.inbox") }} />
      <Tabs.Screen name="pulse" options={{ title: t("tabs.pulse") }} />
      <Tabs.Screen name="you" options={{ title: t("tabs.you") }} />
    </Tabs>
  );
}
