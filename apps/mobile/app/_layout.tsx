import React from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import AuthAndSetupScreen from "@/app/auth";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";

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
        <ActivityIndicator color={palette.accentLime} size="large" />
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
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}
