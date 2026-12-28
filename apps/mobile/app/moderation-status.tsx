import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft, FileWarning, HeartHandshake, Scale } from "lucide-react-native";
import { ModerationAppealFormCard } from "@/src/components/account/ModerationAppealFormCard";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type GrievanceOfficerInfo,
  type MyModerationStatusResponse,
  type ReportTargetType,
  vitalClient,
} from "@/src/lib/api";
import {
  formatAppealDecision,
  formatAppealTargetType,
  formatModerationStatus,
  formatPostType,
  formatReportPriorityTier,
} from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function ModerationStatusScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [officer, setOfficer] = useState<GrievanceOfficerInfo | null>(null);
  const [modStatus, setModStatus] = useState<MyModerationStatusResponse | null>(null);
  const [targetType, setTargetType] = useState<ReportTargetType>("post");
  const [targetId, setTargetId] = useState("");
  const [reportId, setReportId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [offRes, statusRes] = await Promise.all([
        vitalClient.getGrievanceOfficer(),
        vitalClient.getMyModerationStatus(),
      ]);
      setOfficer(offRes);
      setModStatus(statusRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load moderation details.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  async function handleSubmitAppeal(): Promise<void> {
    if (submitting) return;
    setFormError(null);
    setStatusMsg(null);

    if (!targetId.trim() && !reportId.trim()) {
      setFormError("Please enter a Target ID or Report ID to review.");
      return;
    }
    if (reason.trim().length < 5) {
      setFormError("Please share at least 5 characters explaining what we should re-check.");
      return;
    }

    setSubmitting(true);
    try {
      await vitalClient.submitModerationAppeal({
        report_id: reportId.trim() || null,
        target_type: targetType,
        target_id: targetId.trim() || undefined,
        reason: reason.trim(),
      });
      setReason("");
      setTargetId("");
      setReportId("");
      setStatusMsg("Appeal submitted for fair review within the 15-day SLA.");
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not submit appeal.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeOfficer = officer ?? modStatus?.grievance_officer ?? null;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.backBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          <ChevronLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <Text style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
          Trust, Appeals &amp; Grievance
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadAll} /> : null}
        {statusMsg ? (
          <Text style={[TYPE.secondary, { color: palette.successText }]}>{statusMsg}</Text>
        ) : null}

        {activeOfficer ? (
          <VitalSurface testID="grievance-officer-card" elevated style={{ gap: SPACING.sm }}>
            <View style={styles.titleRow}>
              <Scale size={17} color={palette.accentAI} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                Grievance Officer (India IT Rules 2021)
              </Text>
            </View>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{activeOfficer.name}</Text>
            <Text selectable style={[TYPE.secondary, { color: palette.accentCyan }]}>
              {activeOfficer.email}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{activeOfficer.address}</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{activeOfficer.sla_policy}</Text>
            <View style={[styles.helplineBox, { backgroundColor: palette.surface }]}>
              <HeartHandshake size={16} color={palette.accentLimeText} />
              <Text style={[TYPE.caption, { color: palette.textPrimary, flex: 1 }]}>
                {activeOfficer.tele_manas_helpline}
              </Text>
            </View>
          </VitalSurface>
        ) : null}

        <VitalSurface style={{ gap: SPACING.sm }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Submitted Reports</Text>
          {!modStatus || modStatus.submitted_reports.length === 0 ? (
            <EmptyState
              title="No submitted reports"
              description="Reports you submit in Pulse or Inbox appear here with live SLA status."
            />
          ) : (
            modStatus.submitted_reports.map((rep) => (
              <VitalSurface key={rep.id} elevated style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {formatAppealTargetType(rep.target_type)} · {rep.target_id}
                  </Text>
                  <Badge tone="cyan" label={formatModerationStatus(rep.status)} />
                </View>
                <Badge tone="warning" label={formatReportPriorityTier(rep.priority_tier)} />
              </VitalSurface>
            ))
          )}
        </VitalSurface>

        {modStatus && modStatus.moderated_posts.length > 0 ? (
          <VitalSurface style={{ gap: SPACING.sm }}>
            <View style={styles.titleRow}>
              <FileWarning size={16} color={palette.warningText} />
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Hidden Posts</Text>
            </View>
            {modStatus.moderated_posts.map((post) => (
              <VitalSurface key={post.id} elevated style={styles.rowBetween}>
                <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>
                  {formatPostType(post.post_type)} · {post.id}
                </Text>
                <VitalButton
                  testID={`prefill-appeal-post-${post.id}`}
                  label="Appeal"
                  variant="secondary"
                  compact
                  onPress={() => {
                    setTargetType("post");
                    setTargetId(post.id);
                  }}
                />
              </VitalSurface>
            ))}
          </VitalSurface>
        ) : null}

        <VitalSurface style={{ gap: SPACING.sm }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>My Appeals</Text>
          {!modStatus || modStatus.appeals.length === 0 ? (
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              No appeals filed. If a post or decision needs another look, submit one below without penalty.
            </Text>
          ) : (
            modStatus.appeals.map((appeal) => (
              <VitalSurface key={appeal.id} elevated style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {formatAppealTargetType(appeal.target_type)} · {appeal.target_id}
                  </Text>
                  <Badge tone="ai" label={formatAppealDecision(appeal.status)} />
                </View>
                {appeal.resolution_note ? (
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {appeal.resolution_note}
                  </Text>
                ) : null}
              </VitalSurface>
            ))
          )}
        </VitalSurface>

        <ModerationAppealFormCard
          targetType={targetType}
          onSelectTargetType={setTargetType}
          targetId={targetId}
          onChangeTargetId={setTargetId}
          reportId={reportId}
          onChangeReportId={setReportId}
          reason={reason}
          onChangeReason={setReason}
          formError={formError}
          submitting={submitting}
          onSubmit={() => void handleSubmitAppeal()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  backBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 40 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  itemCard: { gap: SPACING.xs + 2 },
  helplineBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: SPACING.sm, borderRadius: RADII.md },
});
