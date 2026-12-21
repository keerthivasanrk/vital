import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ShieldCheck, Sparkles } from "lucide-react-native";
import { AuthConsentNotice } from "@/src/components/auth/AuthConsentNotice";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function AuthAndSetupScreen() {
  const { token, needsSetup, apiBaseUrl, signIn, register, completeSetup } = useAuth();
  const { palette } = useTheme();

  const [mode, setMode] = useState<"register" | "login">("register");
  const [showDevServer, setShowDevServer] = useState(false);
  const [serverUrl, setServerUrl] = useState(apiBaseUrl);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dob, setDob] = useState("1998-05-15");
  const [dpdpConsent, setDpdpConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAuth(): Promise<void> {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "register") {
        if (!displayName.trim()) {
          setError("Please enter your display name.");
          return;
        }
        if (!dpdpConsent) {
          setError("Please review and opt into DPDP health-data processing consent to register.");
          return;
        }
        await register({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          dob,
          dpdpHealthConsent: dpdpConsent,
          baseUrl: serverUrl,
        });
      } else {
        await signIn(email.trim(), password, serverUrl);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (msg.toLowerCase().includes("already registered") && mode === "register") {
        setMode("login");
        setError("Account already exists — switched to Sign In.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  if (token && needsSetup) {
    return <OnboardingFlow onComplete={completeSetup} />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandRow}>
          <Sparkles size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.accentLimeText, letterSpacing: 1.4 }]}>
            VITAL · OWN YOUR PROGRESS
          </Text>
        </View>
        <Text style={[TYPE.hero, { color: palette.textPrimary }]}>
          {mode === "register" ? "Begin your personal health journey" : "Welcome back"}
        </Text>
        <Text style={[TYPE.body, { color: palette.textSecondary }]}>
          Your personal health journey, powered by intelligence and connected by people.
        </Text>

        <View style={styles.segWrap}>
          {(
            [
              { id: "register", label: "Create Account" },
              { id: "login", label: "Sign In" },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setMode(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segBtn,
                  { backgroundColor: active ? palette.surfaceElevated : "transparent" },
                ]}
              >
                <Text
                  style={[
                    TYPE.bodyStrong,
                    { color: active ? palette.textPrimary : palette.textSecondary, textAlign: "center" },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <VitalSurface style={styles.formGap}>
          {mode === "register" ? (
            <>
              <VitalInput
                label="Display Name"
                placeholder="e.g. Aarav Sharma"
                value={displayName}
                onChangeText={setDisplayName}
              />
              <VitalInput
                label="Date of Birth (Adults 18+)"
                placeholder="YYYY-MM-DD"
                value={dob}
                onChangeText={setDob}
              />
            </>
          ) : null}

          <VitalInput
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <VitalInput
            label="Password"
            placeholder="Minimum 8 characters"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          {mode === "register" ? (
            <AuthConsentNotice dpdpConsent={dpdpConsent} onToggleConsent={setDpdpConsent} />
          ) : null}

          {error ? <ErrorBanner message={error} /> : null}

          <VitalButton
            label={mode === "register" ? "Continue" : "Sign In"}
            loading={loading}
            onPress={() => void handleAuth()}
          />

          <View style={styles.privacyNote}>
            <ShieldCheck size={15} color={palette.textSecondary} />
            <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
              Health metrics &amp; camera evidence stay private by default. Tokens stored in
              hardware-backed SecureStore.
            </Text>
          </View>
        </VitalSurface>

        <Pressable
          onPress={() => setShowDevServer(!showDevServer)}
          accessibilityRole="button"
          accessibilityLabel={
            showDevServer ? "Hide API Connection Settings" : "Environment or API Server Settings"
          }
          style={styles.devBtn}
        >
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            {showDevServer ? "Hide API Connection Settings" : "Environment / API Server Settings"}
          </Text>
        </Pressable>

        {showDevServer ? (
          <VitalSurface elevated>
            <VitalInput
              label="EXPO_PUBLIC_API_BASE_URL"
              value={serverUrl}
              onChangeText={setServerUrl}
              autoCapitalize="none"
              helper="Resolved automatically from environment or Expo bundler host."
            />
          </VitalSurface>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.xxl, gap: SPACING.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  segWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  segBtn: {
    flexGrow: 1,
    minWidth: 132,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  formGap: { gap: SPACING.md },
  privacyNote: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  devBtn: {
    alignSelf: "center",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
});
