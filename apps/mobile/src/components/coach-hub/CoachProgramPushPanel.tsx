import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Send } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachProgramPushInput,
  type CoachProgramPushResponse,
  vitalClient,
} from "@/src/lib/api";
import { formatProgramPlanKind } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

const PLAN_KINDS: readonly NonNullable<CoachProgramPushInput["plan_kind"]>[] = [
  "workout",
  "meal",
  "habit",
  "hybrid",
];

export interface CoachProgramPushPanelProps {
  readonly enrollmentId: string;
  readonly note: string;
  readonly onChangeNote: (value: string) => void;
  readonly isAiAssisted: boolean;
  readonly onChangeAiAssisted: (value: boolean) => void;
  readonly onProgramPushed?: (result: CoachProgramPushResponse) => void;
}

export function CoachProgramPushPanel({
  enrollmentId,
  note,
  onChangeNote,
  isAiAssisted,
  onChangeAiAssisted,
  onProgramPushed,
}: CoachProgramPushPanelProps) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [planKind, setPlanKind] =
    useState<NonNullable<CoachProgramPushInput["plan_kind"]>>("workout");
  const [pushResult, setPushResult] = useState<CoachProgramPushResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handlePush(): Promise<void> {
    if (busy) return;
    if (title.trim().length < 2) {
      setErrorMsg("Enter a program proposal title (at least 2 characters).");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.pushCoachProgram(enrollmentId, {
        title: title.trim(),
        plan_kind: planKind,
        note: note.trim(),
        is_ai_assisted: isAiAssisted,
        plan_payload: { source: "coach_hub" },
      });
      setPushResult(res);
      setTitle("");
      onChangeNote("");
      onProgramPushed?.(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not push program proposal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VitalSurface testID="program-push-panel" style={styles.card}>
      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Push Program Proposal</Text>
      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

      <VitalInput
        testID="program-push-title-input"
        label="Proposal Title"
        placeholder="e.g., Week 2 Calisthenics Foundation"
        value={title}
        onChangeText={setTitle}
      />

      <View style={styles.chips}>
        {PLAN_KINDS.map((kind) => (
          <Chip
            key={kind}
            testID={`program-push-kind-${kind}`}
            label={formatProgramPlanKind(kind)}
            selected={planKind === kind}
            onPress={() => setPlanKind(kind)}
          />
        ))}
      </View>

      <VitalInput
        testID="program-push-note-input"
        label="Coach Note"
        placeholder="Guidance & pacing notes for client Inbox"
        value={note}
        onChangeText={onChangeNote}
        multiline
      />

      <Toggle
        testID="program-push-ai-toggle"
        label="Label as VITA Coach Assist (AI-Drafted)"
        value={isAiAssisted}
        onValueChange={onChangeAiAssisted}
      />

      <VitalButton
        testID="program-push-submit-btn"
        label="Push Program Proposal"
        compact
        loading={busy}
        icon={<Send size={15} color={palette.accentLimeInk} />}
        onPress={() => void handlePush()}
      />

      {pushResult ? (
        <Banner
          testID="program-push-success-banner"
          tone="info"
          title={`${pushResult.outbox_event_type} · ${pushResult.title}`}
          message={`${pushResult.client_summary}${pushResult.ai_attribution_label ? ` (${pushResult.ai_attribution_label})` : ""}`}
        />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
