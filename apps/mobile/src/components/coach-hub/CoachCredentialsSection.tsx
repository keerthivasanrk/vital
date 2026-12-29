import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, Upload } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type CoachCredentialPublic, vitalClient } from "@/src/lib/api";
import { formatCoachVerification, formatCredentialType } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

const CREDENTIAL_TYPES = [
  "cpt",
  "dietitian",
  "nutritionist",
  "yoga_ryt",
  "strength_coach",
  "running_coach",
] as const;

export interface CoachCredentialsSectionProps {
  readonly hasProfile: boolean;
  readonly credentials: readonly CoachCredentialPublic[];
  readonly onUploaded: (credential: CoachCredentialPublic) => void;
}

export function CoachCredentialsSection({
  hasProfile,
  credentials,
  onUploaded,
}: CoachCredentialsSectionProps) {
  const { palette } = useTheme();
  const [credType, setCredType] = useState<string>("cpt");
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [issuedYear, setIssuedYear] = useState("2024");
  const [credNumber, setCredNumber] = useState("");
  const [filename, setFilename] = useState("credential.pdf");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleUpload(): Promise<void> {
    if (busy || !hasProfile) return;
    if (title.trim().length < 2 || issuer.trim().length < 2) {
      setErrorMsg("Enter credential title and issuing organization.");
      return;
    }
    const parsedYear = issuedYear.trim() ? Number.parseInt(issuedYear.trim(), 10) : null;
    if (parsedYear !== null && (Number.isNaN(parsedYear) || parsedYear < 1960 || parsedYear > 2035)) {
      setErrorMsg("Issued year must be between 1960 and 2035.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const created = await vitalClient.uploadCoachCredential({
        credential_type: credType,
        title: title.trim(),
        issuer: issuer.trim(),
        credential_number: credNumber.trim() || null,
        issued_year: parsedYear,
        filename: filename.trim() || "credential.pdf",
      });
      onUploaded(created);
      setTitle("");
      setIssuer("");
      setCredNumber("");
      setStatusMsg("Credential submitted for verification review.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not upload credential.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VitalSurface testID="coach-credentials-section" style={styles.card}>
      <View style={styles.titleRow}>
        <Award size={18} color={palette.accentAI} />
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Credentials &amp; Certificates</Text>
      </View>

      {credentials.length === 0 ? (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          No credentials submitted yet. Dietitian credentials are required for Clinical Nutrition
          (MNT) offers.
        </Text>
      ) : (
        <View style={styles.list}>
          {credentials.map((cred) => {
            const tone =
              cred.verification_status === "verified"
                ? "success"
                : cred.verification_status === "rejected"
                  ? "error"
                  : "warning";
            return (
              <View
                key={cred.id}
                testID={`coach-credential-item-${cred.id}`}
                style={[styles.credRow, { backgroundColor: palette.surfaceElevated }]}
              >
                <View style={styles.credHead}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                    {cred.title}
                  </Text>
                  <Badge tone={tone} label={formatCoachVerification(cred.verification_status)} />
                </View>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatCredentialType(cred.credential_type)} · {cred.issuer}
                  {cred.issued_year ? ` · ${formatNumber(cred.issued_year)}` : ""}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {!hasProfile ? (
        <Banner
          tone="info"
          message="Submit your Coach KYC profile above before uploading credential certificates."
        />
      ) : (
        <View style={styles.form}>
          {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}
          {statusMsg ? <Banner tone="info" message={statusMsg} /> : null}

          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>CREDENTIAL TYPE</Text>
          <View style={styles.chips}>
            {CREDENTIAL_TYPES.map((ct) => (
              <Chip
                key={ct}
                testID={`cred-type-${ct}`}
                label={formatCredentialType(ct)}
                selected={credType === ct}
                onPress={() => setCredType(ct)}
              />
            ))}
          </View>

          <VitalInput
            testID="cred-title-input"
            label="Certificate Title"
            placeholder="e.g., ACE Certified Personal Trainer"
            value={title}
            onChangeText={setTitle}
          />
          <VitalInput
            testID="cred-issuer-input"
            label="Issuing Organization"
            placeholder="e.g., ACE Fitness / IDA"
            value={issuer}
            onChangeText={setIssuer}
          />
          <View style={styles.split}>
            <View style={styles.half}>
              <VitalInput
                testID="cred-year-input"
                label="Issued Year"
                keyboardType="number-pad"
                maxLength={4}
                value={issuedYear}
                onChangeText={setIssuedYear}
              />
            </View>
            <View style={styles.half}>
              <VitalInput
                testID="cred-number-input"
                label="License / ID (Optional)"
                value={credNumber}
                onChangeText={setCredNumber}
              />
            </View>
          </View>
          <VitalInput
            testID="cred-filename-input"
            label="Evidence Filename"
            placeholder="credential.pdf"
            value={filename}
            onChangeText={setFilename}
          />
          <VitalButton
            testID="cred-upload-btn"
            label="Submit Credential for Review"
            variant="secondary"
            compact
            loading={busy}
            icon={<Upload size={15} color={palette.textPrimary} />}
            onPress={() => void handleUpload()}
          />
        </View>
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  list: { gap: SPACING.xs },
  credRow: { borderRadius: 12, padding: SPACING.sm, gap: 4 },
  credHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  form: { gap: SPACING.sm, paddingTop: SPACING.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  split: { flexDirection: "row", gap: SPACING.sm },
  half: { flex: 1 },
});
