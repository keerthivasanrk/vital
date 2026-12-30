import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Sparkles } from "lucide-react-native";
import { AdultOnlyNoticeCard } from "@/src/components/auth/AdultOnlyNoticeCard";
import { calculateExactAge } from "@/src/components/auth/ageGate";
import { AuthChallengePanel } from "@/src/components/auth/AuthChallengePanel";
import { AuthFormPanel } from "@/src/components/auth/AuthFormPanel";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { useAuthScreenState } from "@/src/components/auth/useAuthScreenState";
import { GhostButton } from "@/src/components/ui/Button";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export { calculateExactAge };

export interface AuthAndSetupScreenProps {
  readonly onBackToWelcome?: () => void;
}

export default function AuthAndSetupScreen({ onBackToWelcome }: AuthAndSetupScreenProps) {
  const router = useRouter();
  const { palette } = useTheme();
  const state = useAuthScreenState();

  function handleBackToWelcome(): void {
    state.setAgeBlocked(false);
    state.cancelChallenge();
    if (onBackToWelcome) {
      onBackToWelcome();
      return;
    }
    router.replace("/welcome");
  }

  if (state.token && state.needsSetup) {
    return <OnboardingFlow onComplete={state.completeSetup} />;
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

        {state.ageBlocked ? (
          <AdultOnlyNoticeCard
            dob={state.dob.trim()}
            onEditDob={() => state.setAgeBlocked(false)}
            onBack={handleBackToWelcome}
          />
        ) : state.challengeState ? (
          <AuthChallengePanel
            challenge={state.challengeState}
            code={state.challengeCode}
            onChangeCode={state.setChallengeCode}
            onSelectOtpChannel={state.selectOtpChannel}
            onChangeOtpIdentifier={state.updateOtpIdentifier}
            loading={state.loading}
            error={state.error}
            onSubmitMfa={() => void state.handleMfaSubmit()}
            onRequestOtp={() => void state.handleOtpRequest()}
            onSubmitOtp={() => void state.handleOtpVerify()}
            onCancel={state.cancelChallenge}
          />
        ) : (
          <AuthFormPanel
            mode={state.mode}
            onChangeMode={state.changeMode}
            displayName={state.displayName}
            onChangeDisplayName={state.setDisplayName}
            dob={state.dob}
            onChangeDob={state.setDob}
            email={state.email}
            onChangeEmail={state.setEmail}
            password={state.password}
            onChangePassword={state.setPassword}
            dpdpConsent={state.dpdpConsent}
            onToggleDpdpConsent={state.setDpdpConsent}
            error={state.error}
            loading={state.loading}
            onSubmit={() => void state.handleAuth()}
            onStartOtpSignIn={state.startOtpMode}
            showDevServer={state.showDevServer}
            onToggleDevServer={() => state.setShowDevServer(!state.showDevServer)}
            serverUrl={state.serverUrl}
            onChangeServerUrl={state.setServerUrl}
            onResetServerUrl={() => void state.resetServerUrl()}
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
