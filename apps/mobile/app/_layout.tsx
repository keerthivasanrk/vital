import "@/src/lib/i18n";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import AuthAndSetupScreen from "@/app/auth";
import WelcomeScreen from "@/app/welcome";
import { BiometricLockGate } from "@/src/components/auth/BiometricLockGate";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { ToastProvider } from "@/src/components/ui/Toast";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { LocaleProvider, useLocale } from "@/src/context/LocaleContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";
import { vitalQueryClient } from "@/src/lib/queryClient";
import { initTelemetry } from "@/src/lib/telemetry";

function UnauthenticatedGate() {
  const [showAuth, setShowAuth] = useState(false);

  if (showAuth) {
    return <AuthAndSetupScreen onBackToWelcome={() => setShowAuth(false)} />;
  }
  return <WelcomeScreen onContinueToAuth={() => setShowAuth(true)} />;
}

function RootNavigator({ fontsReady }: { readonly fontsReady: boolean }) {
  const { token, needsSetup, hydrating, completeSetup } = useAuth();
  const { palette } = useTheme();
  const { t } = useLocale();

  if (hydrating || !fontsReady) {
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

  if (!token) {
    return (
      <>
        <StatusBar style={palette.mode === "dark" ? "light" : "dark"} />
        <UnauthenticatedGate />
      </>
    );
  }

  return (
    <>
      <StatusBar style={palette.mode === "dark" ? "light" : "dark"} />
      <BiometricLockGate>
        {needsSetup ? (
          <OnboardingFlow onComplete={completeSetup} />
        ) : (
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: palette.background },
              headerTintColor: palette.textPrimary,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: palette.background },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="welcome" options={{ headerShown: false }} />
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
            <Stack.Screen name="scientific-references" options={{ headerShown: false }} />
            <Stack.Screen name="fuel/index" options={{ title: t("fuel.title") }} />
            <Stack.Screen name="fuel/nutrients" options={{ title: t("fuel.nutrients24Title") }} />
            <Stack.Screen name="fuel/plan" options={{ title: t("fuel.weeklyPlanTitle") }} />
            <Stack.Screen name="fuel/meal/[id]" options={{ title: "FUEL · Meal Detail" }} />
            <Stack.Screen name="flow" options={{ title: t("flow.title") }} />
            <Stack.Screen name="rest" options={{ title: t("rest.title") }} />
            <Stack.Screen name="train/index" options={{ title: t("train.title") }} />
            <Stack.Screen name="train/library" options={{ title: t("train.exerciseLibrary") }} />
            <Stack.Screen name="train/exercise/[id]" options={{ title: "TRAIN · Exercise Guide" }} />
            <Stack.Screen name="train/workout/[id]" options={{ title: "TRAIN · Workout Player" }} />
            <Stack.Screen name="battles" options={{ title: t("battles.title") }} />
            <Stack.Screen name="trophies" options={{ headerShown: false }} />
            <Stack.Screen name="flex-card" options={{ headerShown: false }} />
            <Stack.Screen name="notifications" options={{ headerShown: false }} />
            <Stack.Screen name="widgets-preview" options={{ headerShown: false }} />
            <Stack.Screen name="crews/index" options={{ headerShown: false }} />
            <Stack.Screen name="moderation-status" options={{ headerShown: false }} />
            <Stack.Screen name="account-centre" options={{ title: t("today.accountCentreTitle") }} />
            <Stack.Screen name="privacy-ledger" options={{ headerShown: false }} />
            <Stack.Screen name="security-centre" options={{ headerShown: false }} />
            <Stack.Screen name="plans" options={{ headerShown: false }} />
            <Stack.Screen name="coaches/index" options={{ headerShown: false }} />
            <Stack.Screen name="coaches/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="coach-hub/index" options={{ headerShown: false }} />
            <Stack.Screen name="social-profile" options={{ title: "Athlete Profile" }} />
            <Stack.Screen
              name="vita/index"
              options={{ presentation: "modal", title: t("vita.title") }}
            />
            <Stack.Screen
              name="vita/memory"
              options={{ title: "VITA · Memory Manager" }}
            />
            <Stack.Screen
              name="camera-verify"
              options={{ presentation: "modal", title: "Live Camera Evidence" }}
            />
            {__DEV__ ? (
              <Stack.Screen name="dev-gallery" options={{ title: "Aura Component Gallery" }} />
            ) : null}
          </Stack>
        )}
      </BiometricLockGate>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const fontsReady = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    initTelemetry();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={vitalQueryClient}>
        <ThemeProvider>
          <AuthProvider>
            <LocaleProvider>
              <BottomSheetModalProvider>
                <ToastProvider>
                  <RootNavigator fontsReady={fontsReady} />
                </ToastProvider>
              </BottomSheetModalProvider>
            </LocaleProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
