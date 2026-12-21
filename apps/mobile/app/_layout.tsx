import "@/src/lib/i18n";
import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import AuthAndSetupScreen from "@/app/auth";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";
import { vitalQueryClient } from "@/src/lib/queryClient";
import { initTelemetry } from "@/src/lib/telemetry";

function RootNavigator() {
  const { token, needsSetup, hydrating } = useAuth();
  const { palette } = useTheme();

  if (hydrating) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: palette.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={palette.accentLimeText} size="large" />
      </View>
    );
  }

  if (!token || needsSetup) {
    return <AuthAndSetupScreen />;
  }

  return (
    <>
      <StatusBar style={palette.mode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.background },
          headerTintColor: palette.textPrimary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="fuel" options={{ title: "FUEL · Nutrition" }} />
        <Stack.Screen name="flow" options={{ title: "FLOW · Hydration" }} />
        <Stack.Screen name="train" options={{ title: "TRAIN · Fitness Engine" }} />
        <Stack.Screen name="battles" options={{ title: "Battles & Trophies" }} />
        <Stack.Screen name="account-centre" options={{ title: "Account Centre" }} />
        <Stack.Screen name="social-profile" options={{ title: "Athlete Profile" }} />
        <Stack.Screen
          name="vita"
          options={{ presentation: "modal", title: "VITA · Health Intelligence" }}
        />
        <Stack.Screen
          name="camera-verify"
          options={{ presentation: "modal", title: "Live Camera Evidence" }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    initTelemetry();
  }, []);

  return (
    <QueryClientProvider client={vitalQueryClient}>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
