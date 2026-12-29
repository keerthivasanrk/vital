import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CoachCredentialsSection } from "@/src/components/coach-hub/CoachCredentialsSection";
import { CoachKycStatusCard } from "@/src/components/coach-hub/CoachKycStatusCard";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type CoachCredentialPublic, type CoachPrivateProfile, vitalClient } from "@/src/lib/api";
import { formatCoachLanguage, formatCoachSpecialty } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

const SPECIALTIES = [
  "strength", "calisthenics", "running", "yoga", "nutrition", "mobility", "indian_meals", "general_fitness",
] as const;
const LANGUAGES = ["en", "hi", "ta"] as const;
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export interface CoachKycApplyPanelProps {
  readonly profile: CoachPrivateProfile | null;
  readonly onApplied: (updated: CoachPrivateProfile) => void;
  readonly onCredentialUploaded?: (credential: CoachCredentialPublic) => void;
}

export function CoachKycApplyPanel({
  profile,
  onApplied,
  onCredentialUploaded,
}: CoachKycApplyPanelProps) {
  const { palette } = useTheme();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [legalName, setLegalName] = useState(profile?.legal_name ?? "");
  const [city, setCity] = useState(profile?.city ?? "");
  const [panInput, setPanInput] = useState("");
  const [gstin, setGstin] = useState(profile?.gstin ?? "");
  const [grievanceEmail, setGrievanceEmail] = useState(
    profile?.seller_disclosure.grievance_contact ?? ""
  );
  const [specialties, setSpecialties] = useState<string[]>(
    profile?.specialties.length ? [...profile.specialties] : ["strength"]
  );
  const [languages, setLanguages] = useState<string[]>(
    profile?.languages.length ? [...profile.languages] : ["en"]
  );
  const [scopeAck, setScopeAck] = useState(true);
  const [zeroSuppPledge, setZeroSuppPledge] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  function toggleItem(list: string[], value: string, setter: (next: string[]) => void): void {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  }

  async function handleSubmit(): Promise<void> {
    if (busy) return;
    if (displayName.trim().length < 2 || legalName.trim().length < 2) {
      setErrorMsg("Display name and legal entity name are required.");
      return;
    }
    const cleanPan = panInput.trim().toUpperCase();
    if (cleanPan && !PAN_PATTERN.test(cleanPan)) {
      setErrorMsg("PAN must match 10-character format (e.g., ABCDE1234F).");
      return;
    }
    if (!scopeAck || !zeroSuppPledge) {
      setErrorMsg("Non-diagnostic scope and zero-supplements pledge are required.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await vitalClient.applyAsCoach({
        display_name: displayName.trim(),
        legal_name: legalName.trim(),
        city: city.trim() || null,
        pan_number: cleanPan || null,
        gstin: gstin.trim().toUpperCase() || null,
        grievance_contact_email: grievanceEmail.trim() || null,
        specialties: specialties.length > 0 ? specialties : ["general_fitness"],
        languages: languages.length > 0 ? languages : ["en"],
        scope_acknowledged: scopeAck,
        zero_supplements_pledge: zeroSuppPledge,
        is_accepting_clients: true,
      });
      setPanInput("");
      onApplied(updated);
      setStatusMsg("KYC profile saved. Only masked PAN (XXXXXX1234) is shown in status views.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not submit Coach KYC application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      {profile ? <CoachKycStatusCard profile={profile} /> : null}

      <VitalSurface testID="coach-kyc-form-card" style={styles.card}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {profile ? "Update Coach KYC & Seller Disclosure" : "Apply as Verified Coach"}
        </Text>
        {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}
        {statusMsg ? <Banner tone="info" message={statusMsg} /> : null}

        <VitalInput testID="kyc-display-name-input" label="Public Coach Name" placeholder="e.g., Meera Rao" value={displayName} onChangeText={setDisplayName} />
        <VitalInput testID="kyc-legal-name-input" label="Legal Name (E-Commerce Rules 2020)" placeholder="Legal individual or business name" value={legalName} onChangeText={setLegalName} />
        <VitalInput testID="kyc-city-input" label="City (Optional)" placeholder="e.g., Bengaluru" value={city} onChangeText={setCity} />
        <VitalInput testID="kyc-pan-input" label="PAN (Optional · Masked as XXXXXX1234)" placeholder="ABCDE1234F" autoCapitalize="characters" maxLength={10} value={panInput} onChangeText={setPanInput} helper="Cleared from device state immediately on submit; never shown raw." />
        <VitalInput testID="kyc-gstin-input" label="GSTIN (Optional)" placeholder="29ABCDE1234F1Z5" autoCapitalize="characters" maxLength={15} value={gstin} onChangeText={setGstin} />
        <VitalInput testID="kyc-grievance-email-input" label="Grievance Email (Optional)" keyboardType="email-address" autoCapitalize="none" placeholder="grievance@example.in" value={grievanceEmail} onChangeText={setGrievanceEmail} />

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SPECIALTIES</Text>
        <View style={styles.chips}>
          {SPECIALTIES.map((spec) => (
            <Chip key={spec} testID={`kyc-spec-${spec}`} label={formatCoachSpecialty(spec)} selected={specialties.includes(spec)} onPress={() => toggleItem(specialties, spec, setSpecialties)} />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>LANGUAGES</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((lang) => (
            <Chip key={lang} testID={`kyc-lang-${lang}`} label={formatCoachLanguage(lang)} selected={languages.includes(lang)} onPress={() => toggleItem(languages, lang, setLanguages)} />
          ))}
        </View>

        <Toggle testID="kyc-scope-toggle" label="Non-Diagnostic Wellness Scope" subtitle="Coaching provides education & habit support, never medical diagnosis." value={scopeAck} onValueChange={setScopeAck} />
        <Toggle testID="kyc-pledge-toggle" label="Zero-Supplements & Zero-PEDs Pledge" subtitle="No supplements, steroids, fat burners, or SARMs promoted or sold." value={zeroSuppPledge} onValueChange={setZeroSuppPledge} />

        <VitalButton testID="kyc-submit-btn" label={profile ? "Update Coach Application" : "Submit Coach KYC Application"} loading={busy} onPress={() => void handleSubmit()} />
      </VitalSurface>

      <CoachCredentialsSection
        hasProfile={Boolean(profile)}
        credentials={profile?.credentials ?? []}
        onUploaded={(cred) => {
          if (onCredentialUploaded) {
            onCredentialUploaded(cred);
          } else if (profile) {
            onApplied({
              ...profile,
              credentials: [cred, ...profile.credentials.filter((c) => c.id !== cred.id)],
            });
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  card: { gap: SPACING.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
