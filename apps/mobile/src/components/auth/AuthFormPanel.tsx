import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { AuthConsentNotice } from "@/src/components/auth/AuthConsentNotice";
import { GhostButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface AuthFormPanelProps {
  readonly mode: "register" | "login";
  readonly onChangeMode: (next: "register" | "login") => void;
  readonly displayName: string;
  readonly onChangeDisplayName: (val: string) => void;
  readonly dob: string;
  readonly onChangeDob: (val: string) => void;
  readonly email: string;
  readonly onChangeEmail: (val: string) => void;
  readonly password: string;
  readonly onChangePassword: (val: string) => void;
  readonly dpdpConsent: boolean;
  readonly onToggleDpdpConsent: (next: boolean) => void;
  readonly error: string | null;
  readonly loading: boolean;
  readonly onSubmit: () => void;
  readonly onStartOtpSignIn?: () => void;
  readonly showDevServer: boolean;
  readonly onToggleDevServer: () => void;
  readonly serverUrl: string;
  readonly onChangeServerUrl: (val: string) => void;
  readonly onResetServerUrl?: () => void;
}

export function AuthFormPanel(props: AuthFormPanelProps) {
  const { palette } = useTheme();
  const { mode } = props;

  return (
    <>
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
              onPress={() => props.onChangeMode(item.id)}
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
                  {
                    color: active ? palette.textPrimary : palette.textSecondary,
                    textAlign: "center",
                  },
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
              testID="auth-display-name-input"
              label="Display Name"
              placeholder="e.g. Aarav Sharma"
              value={props.displayName}
              onChangeText={props.onChangeDisplayName}
            />
            <VitalInput
              testID="auth-dob-input"
              label="Date of Birth (Adults 18+)"
              placeholder="YYYY-MM-DD"
              value={props.dob}
              onChangeText={props.onChangeDob}
              helper="Format: YYYY-MM-DD"
            />
          </>
        ) : null}

        <VitalInput
          testID="auth-email-input"
          label="Email"
          placeholder="you@example.com"
          value={props.email}
          onChangeText={props.onChangeEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <VitalInput
          testID="auth-password-input"
          label="Password"
          placeholder="Minimum 8 characters"
          value={props.password}
          onChangeText={props.onChangePassword}
          secureTextEntry
        />

        {mode === "register" ? (
          <AuthConsentNotice
            dpdpConsent={props.dpdpConsent}
            onToggleConsent={props.onToggleDpdpConsent}
          />
        ) : null}

        {props.error ? <ErrorBanner message={props.error} /> : null}

        <VitalButton
          testID="auth-submit-btn"
          label={mode === "register" ? "Continue" : "Sign In"}
          loading={props.loading}
          onPress={props.onSubmit}
        />

        {mode === "login" && props.onStartOtpSignIn ? (
          <GhostButton
            testID="auth-otp-mode-btn"
            compact
            label={i18n.t("auth.useOtpSignIn")}
            disabled={props.loading}
            onPress={props.onStartOtpSignIn}
          />
        ) : null}

        <View style={styles.privacyNote}>
          <ShieldCheck size={15} color={palette.textSecondary} />
          <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
            {i18n.t("auth.apple48Disclosure")}
          </Text>
        </View>
      </VitalSurface>

      <Pressable
        testID="auth-dev-server-toggle-btn"
        onPress={props.onToggleDevServer}
        accessibilityRole="button"
        accessibilityLabel={
          props.showDevServer
            ? "Hide API Connection Settings"
            : "Environment or API Server Settings"
        }
        style={styles.devBtn}
      >
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          {props.showDevServer
            ? "Hide API Connection Settings"
            : "Environment / API Server Settings"}
        </Text>
      </Pressable>

      {props.showDevServer ? (
        <VitalSurface elevated style={styles.devCard}>
          <VitalInput
            testID="auth-server-url-input"
            label="EXPO_PUBLIC_API_BASE_URL"
            value={props.serverUrl}
            onChangeText={props.onChangeServerUrl}
            autoCapitalize="none"
            helper="Resolved automatically from environment or Expo bundler host."
          />
          {props.onResetServerUrl ? (
            <GhostButton
              testID="auth-reset-server-btn"
              compact
              label="Use Auto-Detected Server"
              disabled={props.loading}
              onPress={props.onResetServerUrl}
            />
          ) : null}
        </VitalSurface>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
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
  devCard: { gap: SPACING.sm },
});
