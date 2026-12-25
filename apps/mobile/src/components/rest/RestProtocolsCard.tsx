import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2, Pause, Play, Timer, Wind } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { RecoveryProtocolItem, RecoverySessionCreateInput, RecoverySessionItem } from "@/src/lib/api";
import { formatRecoveryCategory } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { formatLocalTime } from "@/src/lib/timezone";
import { getAuraDomainTokens, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface RestProtocolsCardProps {
  readonly protocols: readonly RecoveryProtocolItem[];
  readonly recentSessions: readonly RecoverySessionItem[];
  readonly busy: boolean;
  readonly onCompleteProtocol: (payload: RecoverySessionCreateInput) => void;
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RestProtocolsCard({
  protocols,
  recentSessions,
  busy,
  onCompleteProtocol,
}: RestProtocolsCardProps) {
  const { palette, reducedMotion } = useTheme();
  const restTokens = getAuraDomainTokens(palette.mode, "rest");
  const [selectedKey, setSelectedKey] = useState<string>(protocols[0]?.key ?? "box_breathing");
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const active = protocols.find((p) => p.key === selectedKey) ?? protocols[0];
  const totalSeconds = (active?.duration_minutes ?? 5) * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const stepIndex = active && active.steps.length > 0 ? Math.floor(elapsedSeconds / 4) % active.steps.length : 0;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => (prev + 1 >= totalSeconds ? totalSeconds : prev + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running, totalSeconds]);

  function selectProtocol(item: RecoveryProtocolItem): void {
    setSelectedKey(item.key);
    setRunning(false);
    setElapsedSeconds(0);
  }

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.titleRow}>
        <Wind size={18} color={restTokens.accent} />
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("rest.protocolsTitle")}
        </Text>
      </View>

      <View style={styles.chipRow}>
        {protocols.map((proto) => (
          <Chip
            key={proto.key}
            testID={`rest-protocol-${proto.key}`}
            domain="rest"
            selected={active?.key === proto.key}
            label={`${proto.title} · ${proto.duration_minutes}m`}
            onPress={() => selectProtocol(proto)}
          />
        ))}
      </View>

      {active ? (
        <View
          testID="rest-timer-panel"
          style={[
            styles.timerPanel,
            { backgroundColor: palette.surfaceElevated, borderColor: restTokens.accent },
          ]}
        >
          <View style={styles.timerHeader}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{active.title}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {formatRecoveryCategory(active.category)} · {active.duration_minutes} min
                {reducedMotion ? " · Steady focus" : ""}
              </Text>
            </View>
            <View style={styles.clockRow}>
              <Timer size={16} color={restTokens.accent} />
              <Text style={[TYPE.h3, TABULAR_NUMS, { color: restTokens.accent }]}>
                {formatTimerClock(remainingSeconds)}
              </Text>
            </View>
          </View>

          <View style={styles.stepWrap}>
            {active.steps.map((stepText, idx) => (
              <Badge
                key={`${active.key}-${idx}-${stepText}`}
                tone={running && idx === stepIndex ? "ai" : "neutral"}
                label={stepText}
              />
            ))}
          </View>

          <View style={styles.actionsRow}>
            <VitalButton
              testID="rest-timer-toggle-btn"
              label={running ? i18n.t("rest.pauseTimer") : i18n.t("rest.startTimer")}
              variant="secondary"
              compact
              icon={
                running ? (
                  <Pause size={15} color={palette.textPrimary} />
                ) : (
                  <Play size={15} color={palette.textPrimary} />
                )
              }
              style={{ flex: 1 }}
              onPress={() => setRunning((prev) => !prev)}
            />
            <VitalButton
              testID="rest-complete-protocol-btn"
              label={i18n.t("rest.completeSession")}
              compact
              loading={busy}
              icon={<CheckCircle2 size={15} color={palette.accentLimeInk} />}
              style={{ flex: 1 }}
              onPress={() => {
                setRunning(false);
                onCompleteProtocol({
                  protocol_key: active.key,
                  duration_minutes: active.duration_minutes,
                });
              }}
            />
          </View>
        </View>
      ) : null}

      {recentSessions.length > 0 ? (
        <View style={{ gap: SPACING.xs }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            {i18n.t("rest.recentSessions")}
          </Text>
          {recentSessions.slice(0, 4).map((sess) => (
            <View key={sess.id} style={[styles.sessionRow, { borderColor: palette.divider }]}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.callout, { color: palette.textPrimary }]}>
                  {sess.protocol_title}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {formatRecoveryCategory(sess.category)} · {sess.duration_minutes} min ·{" "}
                  {formatLocalTime(sess.completed_at)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  timerPanel: { borderRadius: RADII.md, borderWidth: 1, padding: SPACING.md, gap: SPACING.md },
  timerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  clockRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  sessionRow: { paddingVertical: SPACING.xs + 2, borderBottomWidth: StyleSheet.hairlineWidth },
});
