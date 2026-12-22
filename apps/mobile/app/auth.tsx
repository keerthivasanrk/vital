import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Sparkles } from "lucide-react-native";
import { AdultOnlyNoticeCard } from "@/src/components/auth/AdultOnlyNoticeCard";
import { calculateExactAge, MINIMUM_ADULT_AGE } from "@/src/components/auth/ageGate";
import { AuthFormPanel } from "@/src/components/auth/AuthFormPanel";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { GhostButton } from "@/src/components/ui/Button";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export { calculateExactAge };

export interface AuthAndSetupScreenProps {
  readonly onBackToWelcome?: () => void;
}

export default function AuthAndSetupScreen({ onBackToWelcome }: AuthAndSetupScreenProps) {
  const router = useRouter();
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
  const [ageBlocked, setAgeBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleBackToWelcome(): void {
    setAgeBlocked(false);
    if (onBackToWelcome) {
      onBackToWelcome();
      return;
    }
    router.replace("/welcome");
  }

  async function handleAuth(): Promise<void> {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "register") {
      if (!displayName.trim()) {
        setError("Please enter your display name.");
        return;
      }
      const age = calculateExactAge(dob);
      if (age === null) {
        setError("Please enter a valid Date of Birth in YYYY-MM-DD format.");
        return;
      }
      if (age < MINIMUM_ADULT_AGE) {
        setAgeBlocked(true);
        return;
      }
      if (!dpdpConsent) {
        setError("Please review and opt into DPDP health-data processing consent to register.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "register") {
        await register({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          dob: dob.trim(),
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
        <View style={styles.topRow}>
          <GhostButton
            testID="auth-back-to-welcome-btn"
            compact
            label="Back to Sample Day"
            icon={<ArrowLeft size={16} color={palette.textPrimary} />}
            onPress={handleBackToWelcome}
          />
        </View>

        <View style={styles.brandRow}>
          <Sparkles size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.accentLimeText, letterSpacing: 1.4 }]}>
            VITAL · OWN YOUR PROGRESS
          </Text>
        </View>

        {ageBlocked ? (
          <AdultOnlyNoticeCard
            dob={dob.trim()}
            onEditDob={() => setAgeBlocked(false)}
            onBack={handleBackToWelcome}
          />
        ) : (
          <AuthFormPanel
            mode={mode}
            onChangeMode={(next) => {
              setError(null);
              setMode(next);
            }}
            displayName={displayName}
            onChangeDisplayName={setDisplayName}
            dob={dob}
            onChangeDob={setDob}
            email={email}
            onChangeEmail={setEmail}
            password={password}
            onChangePassword={setPassword}
            dpdpConsent={dpdpConsent}
            onToggleDpdpConsent={setDpdpConsent}
            error={error}
            loading={loading}
            onSubmit={() => void handleAuth()}
            showDevServer={showDevServer}
            onToggleDevServer={() => setShowDevServer(!showDevServer)}
            serverUrl={serverUrl}
            onChangeServerUrl={setServerUrl}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.xxl, gap: SPACING.lg },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
