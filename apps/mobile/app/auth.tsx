import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlertTriangle, ShieldCheck, Sparkles } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const GOALS = [
  { id: "muscle_building", label: "Build Muscle" },
  { id: "weight_loss", label: "Lose Weight" },
  { id: "weight_gain", label: "Gain Weight" },
  { id: "calisthenics", label: "Calisthenics" },
  { id: "running", label: "Running & Cardio" },
  { id: "general_fitness", label: "Healthy Lifestyle" },
];

const SECONDARY = [
  { id: "calisthenics", label: "Learn Calisthenics" },
  { id: "improve_flexibility", label: "Flexibility & Yoga" },
  { id: "running", label: "Endurance" },
  { id: "develop_healthy_eating_habits", label: "Healthy Eating" },
];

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

  // Conversational onboarding state
  const [onboardStep, setOnboardStep] = useState<1 | 2 | 3>(1);
  const [sex, setSex] = useState<"male" | "female" | "prefer_not_to_say">("male");
  const [heightCm, setHeightCm] = useState("175");
  const [weightKg, setWeightKg] = useState("74");
  const [waistCm, setWaistCm] = useState("81");
  const [activityLevel, setActivityLevel] = useState("moderately_active");
  const [objective, setObjective] = useState("muscle_building");
  const [secondaryObjs, setSecondaryObjs] = useState<string[]>(["calisthenics"]);
  const [gymAvailable, setGymAvailable] = useState(true);
  const [dietPref, setDietPref] = useState<string[]>(["indian_home"]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAuth() {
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
          setLoading(false);
          return;
        }
        if (!dpdpConsent) {
          setError("Please review and opt into DPDP health-data processing consent to register.");
          setLoading(false);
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

  async function finishOnboarding() {
    setError(null);
    setLoading(true);
    try {
      const h = parseFloat(heightCm) || 175;
      const w = parseFloat(weightKg) || 74;
      const waist = parseFloat(waistCm) || 81;

      await vitalClient.submitOnboardingStage(1, { height_cm: h, biological_sex: sex });
      await vitalClient.submitOnboardingStage(4, {
        gym_available: gymAvailable,
        food_preferences: dietPref,
      });
      await vitalClient.submitOnboardingStage(5, {
        training_preferences: {
          [objective === "calisthenics" ? "calisthenics" : gymAvailable ? "gym" : "home"]: "beginner",
        },
      });
      await vitalClient.createGoal({
        primary_objective: objective,
        secondary_objectives: secondaryObjs.filter((s) => s !== objective),
        experience_level: "beginner",
      });
      await vitalClient.recordMeasurement({
        weight_kg: w,
        height_cm: h,
        waist_cm: waist,
        activity_level: activityLevel,
      });
      const style =
        objective === "calisthenics"
          ? "calisthenics"
          : objective === "running"
          ? "cardio"
          : gymAvailable
          ? "gym"
          : "home";
      await vitalClient.generateWorkout({ training_style: style, weekly_days: 4 });
      completeSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save personalization");
    } finally {
      setLoading(false);
    }
  }

  if (token && needsSetup) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.brandRow}>
            <Sparkles size={18} color={palette.accentLime} />
            <Text style={[TYPE.caption, { color: palette.accentLime, letterSpacing: 1.2 }]}>
              STAGE {onboardStep} OF 3 · PERSONALIZATION
            </Text>
          </View>
          <Text style={[TYPE.hero, { color: palette.textPrimary }]}>
            {onboardStep === 1
              ? "Your starting point"
              : onboardStep === 2
              ? "What are we building?"
              : "Your daily rhythm"}
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Every body and lifestyle is unique. VITAL calculates your targets deterministically—never guesswork.
          </Text>

          {onboardStep === 1 && (
            <VitalSurface style={styles.formGap}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                PHYSIOLOGICAL REFERENCE (OPTIONAL)
              </Text>
              <View style={styles.chipRow}>
                {(
                  [
                    { id: "male", label: "Male" },
                    { id: "female", label: "Female" },
                    { id: "prefer_not_to_say", label: "Neutral / Skip" },
                  ] as const
                ).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setSex(item.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: sex === item.id ? palette.accentLimeSoft : palette.surfaceElevated,
                        borderColor: sex === item.id ? palette.accentLime : palette.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPE.secondary,
                        { color: sex === item.id ? palette.accentLime : palette.textPrimary, fontWeight: "600" },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row3}>
                <View style={{ flex: 1 }}>
                  <VitalInput label="Height (cm)" value={heightCm} onChangeText={setHeightCm} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <VitalInput label="Weight (kg)" value={weightKg} onChangeText={setWeightKg} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <VitalInput label="Waist (cm)" value={waistCm} onChangeText={setWaistCm} keyboardType="numeric" />
                </View>
              </View>
              <VitalButton label="Continue" onPress={() => setOnboardStep(2)} />
            </VitalSurface>
          )}

          {onboardStep === 2 && (
            <VitalSurface style={styles.formGap}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIMARY OBJECTIVE</Text>
              <View style={styles.chipRow}>
                {GOALS.map((g) => (
                  <Pressable
                    key={g.id}
                    onPress={() => setObjective(g.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: objective === g.id ? palette.accentLimeSoft : palette.surfaceElevated,
                        borderColor: objective === g.id ? palette.accentLime : palette.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPE.secondary,
                        { color: objective === g.id ? palette.accentLime : palette.textPrimary, fontWeight: "600" },
                      ]}
                    >
                      {g.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: 4 }]}>
                SECONDARY INTERESTS (MULTI-SELECT)
              </Text>
              <View style={styles.chipRow}>
                {SECONDARY.map((s) => {
                  const active = secondaryObjs.includes(s.id);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() =>
                        setSecondaryObjs(
                          active ? secondaryObjs.filter((x) => x !== s.id) : [...secondaryObjs, s.id]
                        )
                      }
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated,
                          borderColor: active ? palette.accentCyan : palette.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[TYPE.secondary, { color: active ? palette.accentCyan : palette.textPrimary }]}>
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.row2}>
                <VitalButton label="Back" variant="secondary" onPress={() => setOnboardStep(1)} style={{ flex: 1 }} />
                <VitalButton label="Continue" onPress={() => setOnboardStep(3)} style={{ flex: 1 }} />
              </View>
            </VitalSurface>
          )}

          {onboardStep === 3 && (
            <VitalSurface style={styles.formGap}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>TRAINING ENVIRONMENT</Text>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => setGymAvailable(true)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: gymAvailable ? palette.accentLimeSoft : palette.surfaceElevated,
                      borderColor: gymAvailable ? palette.accentLime : palette.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[TYPE.secondary, { color: gymAvailable ? palette.accentLime : palette.textPrimary }]}>
                    Gym Access
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setGymAvailable(false)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: !gymAvailable ? palette.accentLimeSoft : palette.surfaceElevated,
                      borderColor: !gymAvailable ? palette.accentLime : palette.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[TYPE.secondary, { color: !gymAvailable ? palette.accentLime : palette.textPrimary }]}>
                    Home / Outdoors
                  </Text>
                </Pressable>
              </View>

              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>ACTIVITY BASELINE</Text>
              <View style={styles.chipRow}>
                {[
                  { id: "sedentary", label: "Desk-bound" },
                  { id: "lightly_active", label: "Lightly Active" },
                  { id: "moderately_active", label: "3–5x / wk" },
                  { id: "very_active", label: "High Volume" },
                ].map((act) => (
                  <Pressable
                    key={act.id}
                    onPress={() => setActivityLevel(act.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: activityLevel === act.id ? palette.accentLimeSoft : palette.surfaceElevated,
                        borderColor: activityLevel === act.id ? palette.accentLime : palette.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[TYPE.secondary, { color: activityLevel === act.id ? palette.accentLime : palette.textPrimary }]}>
                      {act.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>FOOD PREFERENCE</Text>
              <View style={styles.chipRow}>
                {[
                  { id: "indian_home", label: "Indian Home" },
                  { id: "vegetarian", label: "Vegetarian" },
                  { id: "high_protein", label: "High Protein" },
                ].map((fp) => {
                  const active = dietPref.includes(fp.id);
                  return (
                    <Pressable
                      key={fp.id}
                      onPress={() =>
                        setDietPref(active ? dietPref.filter((x) => x !== fp.id) : [...dietPref, fp.id])
                      }
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated,
                          borderColor: active ? palette.accentCyan : palette.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[TYPE.secondary, { color: active ? palette.accentCyan : palette.textPrimary }]}>
                        {fp.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {error ? <Text style={[TYPE.secondary, { color: palette.error }]}>{error}</Text> : null}

              <View style={styles.row2}>
                <VitalButton label="Back" variant="secondary" onPress={() => setOnboardStep(2)} style={{ flex: 1 }} />
                <VitalButton label="Build My Plan" loading={loading} onPress={finishOnboarding} style={{ flex: 1 }} />
              </View>
            </VitalSurface>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandRow}>
          <Sparkles size={18} color={palette.accentLime} />
          <Text style={[TYPE.caption, { color: palette.accentLime, letterSpacing: 1.4 }]}>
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
          <Pressable
            onPress={() => setMode("register")}
            style={[
              styles.segBtn,
              { backgroundColor: mode === "register" ? palette.surfaceElevated : "transparent" },
            ]}
          >
            <Text style={[TYPE.bodyStrong, { color: mode === "register" ? palette.textPrimary : palette.textSecondary }]}>
              Create Account
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode("login")}
            style={[
              styles.segBtn,
              { backgroundColor: mode === "login" ? palette.surfaceElevated : "transparent" },
            ]}
          >
            <Text style={[TYPE.bodyStrong, { color: mode === "login" ? palette.textPrimary : palette.textSecondary }]}>
              Sign In
            </Text>
          </Pressable>
        </View>

        <VitalSurface style={styles.formGap}>
          {mode === "register" && (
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
          )}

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

          {mode === "register" && (
            <>
              <View
                style={[
                  styles.screeningNotice,
                  {
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.borderSubtle,
                  },
                ]}
              >
                <AlertTriangle size={16} color={palette.warning} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
                    Non-Diagnostic &amp; Specialized-Condition Notice
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    VITAL provides general wellness guidance for adults (18+) and is not medical advice or a diagnostic tool. Consult a clinician before using fitness/nutrition targets if you are pregnant, managing an eating-disorder risk, or following renal/medical dietary restrictions.
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => setDpdpConsent((prev) => !prev)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: dpdpConsent }}
                accessibilityLabel="Accept DPDP health-data processing consent"
                style={[
                  styles.consentRow,
                  {
                    backgroundColor: palette.surfaceElevated,
                    borderColor: dpdpConsent ? palette.accentLime : palette.borderSubtle,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
                    DPDP Health-Data Consent (Required)
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    I explicitly consent to VITAL processing my measurements, meals, workouts, and private verification photos per the DPDP Act.
                  </Text>
                </View>
                <Switch
                  value={dpdpConsent}
                  onValueChange={setDpdpConsent}
                  accessibilityLabel="DPDP health-data processing consent toggle"
                  trackColor={{ false: palette.surface, true: palette.accentLime }}
                  thumbColor={palette.textPrimary}
                />
              </Pressable>
            </>
          )}

          {error ? <Text style={[TYPE.secondary, { color: palette.error }]}>{error}</Text> : null}

          <VitalButton
            label={mode === "register" ? "Continue" : "Sign In"}
            loading={loading}
            onPress={handleAuth}
          />

          <View style={styles.privacyNote}>
            <ShieldCheck size={15} color={palette.textSecondary} />
            <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
              Health metrics &amp; camera evidence stay private by default. Tokens stored in hardware-backed SecureStore.
            </Text>
          </View>
        </VitalSurface>

        <Pressable
          onPress={() => setShowDevServer(!showDevServer)}
          accessibilityRole="button"
          accessibilityLabel={showDevServer ? "Hide API Connection Settings" : "Environment or API Server Settings"}
          style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}
        >
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            {showDevServer ? "Hide API Connection Settings" : "Environment / API Server Settings"}
          </Text>
        </Pressable>

        {showDevServer && (
          <VitalSurface elevated>
            <VitalInput
              label="EXPO_PUBLIC_API_BASE_URL"
              value={serverUrl}
              onChangeText={setServerUrl}
              autoCapitalize="none"
              helper="Resolved automatically from environment or Expo bundler host."
            />
          </VitalSurface>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.xxl, gap: SPACING.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  segWrap: { flexDirection: "row", gap: 8 },
  segBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  formGap: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  row2: { flexDirection: "row", gap: 10, marginTop: 4 },
  row3: { flexDirection: "row", gap: 8 },
  privacyNote: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  screeningNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
});
