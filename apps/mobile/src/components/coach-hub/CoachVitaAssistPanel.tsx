import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachCheckInDraftInput,
  type CoachMessageMetaResponse,
  type CoachVitaAssistDraftResponse,
  vitalClient,
} from "@/src/lib/api";
import { formatCoachAssistFocus } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

const FOCUS_AREAS: readonly NonNullable<CoachCheckInDraftInput["focus_area"]>[] = [
  "overall",
  "workouts",
  "meals",
  "recovery",
];

export interface CoachVitaAssistPanelProps {
  readonly enrollmentId: string;
  readonly onCopyToProgram: (draftText: string) => void;
}

export function CoachVitaAssistPanel({
  enrollmentId,
  onCopyToProgram,
}: CoachVitaAssistPanelProps) {
  const { palette } = useTheme();
  const [focusArea, setFocusArea] =
    useState<NonNullable<CoachCheckInDraftInput["focus_area"]>>("overall");
  const [coachPrompt, setCoachPrompt] = useState("");
  const [draft, setDraft] = useState<CoachVitaAssistDraftResponse | null>(null);
  const [draftText, setDraftText] = useState("");
  const [metaSaved, setMetaSaved] = useState<CoachMessageMetaResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGenerate(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setMetaSaved(null);
    try {
      const res = await vitalClient.generateVitaCoachAssistDraft(enrollmentId, {
        focus_area: focusArea,
        coach_prompt: coachPrompt.trim() || null,
      });
      setDraft(res);
      setDraftText(res.draft_summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate VITA Coach Assist draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordMeta(): Promise<void> {
    if (busy || !draftText.trim() || !draft) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const saved = await vitalClient.recordCoachMessageMeta(enrollmentId, {
        message_kind: "vita_assist_draft",
        content: draftText.trim(),
        is_ai_assisted: true,
        coach_edited: draftText.trim() !== draft.draft_summary.trim(),
      });
      setMetaSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not record message note.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VitalSurface testID="vita-assist-panel" style={styles.card}>
      <View style={styles.titleRow}>
        <Sparkles size={17} color={palette.accentAI} />
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>VITA Coach Assist</Text>
      </View>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Synthesizes consented metrics only. Always review and edit before sending.
      </Text>

      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

      <View style={styles.chips}>
        {FOCUS_AREAS.map((area) => (
          <Chip
            key={area}
            testID={`vita-assist-focus-${area}`}
            label={formatCoachAssistFocus(area)}
            selected={focusArea === area}
            onPress={() => setFocusArea(area)}
          />
        ))}
      </View>

      <VitalInput
        testID="vita-assist-prompt-input"
        label="Coach Focus Note (Optional)"
        placeholder="e.g., Suggest a calm home mobility swap"
        value={coachPrompt}
        onChangeText={setCoachPrompt}
      />

      <VitalButton
        testID="vita-assist-generate-btn"
        label="Generate VITA Coach Assist Draft"
        variant="ai"
        compact
        loading={busy}
        icon={<Sparkles size={15} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
        onPress={() => void handleGenerate()}
      />

      {draft ? (
        <View testID="vita-assist-draft-box" style={styles.draftBox}>
          <Badge
            testID="vita-assist-ai-badge"
            tone="ai"
            label="VITA Coach Assist (AI-Drafted — Coach Review Required)"
          />
          <Text testID="vita-assist-attribution" style={[TYPE.caption, { color: palette.accentAIText }]}>
            {draft.ai_attribution_label}
          </Text>
          <VitalInput
            testID="vita-assist-draft-input"
            label="Editable Check-In Note"
            value={draftText}
            onChangeText={setDraftText}
            multiline
          />
          {draft.suggested_adjustments.map((adj, idx) => (
            <Text key={`${idx}-${adj}`} style={[TYPE.caption, { color: palette.textSecondary }]}>
              • {adj}
            </Text>
          ))}
          <View style={styles.actionRow}>
            <VitalButton
              testID="vita-assist-record-meta-btn"
              label="Save Reviewed Note"
              variant="secondary"
              compact
              loading={busy}
              onPress={() => void handleRecordMeta()}
            />
            <VitalButton
              testID="vita-assist-copy-to-program-btn"
              label="Use in Program Push"
              variant="ghost"
              compact
              onPress={() => onCopyToProgram(draftText)}
            />
          </View>
          {metaSaved ? (
            <Banner
              testID="vita-assist-meta-saved"
              tone="info"
              message={`Saved (${metaSaved.ai_attribution_label ?? "Coach authored"})`}
            />
          ) : null}
        </View>
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  draftBox: { gap: SPACING.xs + 2, paddingTop: SPACING.xs },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
