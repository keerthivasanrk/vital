import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Laptop, LogOut, Smartphone } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ActiveSessionItem } from "@/src/lib/api";
import { formatSessionPlatform } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { formatLocalDate, formatLocalTime } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface SessionsListSectionProps {
  readonly sessions: readonly ActiveSessionItem[];
  readonly revokingId: string | null;
  readonly revokingAll: boolean;
  readonly onRevokeSession: (sessionId: string) => void;
  readonly onSignOutOtherDevices: () => void;
}

export function SessionsListSection({
  sessions,
  revokingId,
  revokingAll,
  onRevokeSession,
  onSignOutOtherDevices,
}: SessionsListSectionProps) {
  const { palette } = useTheme();
  const hasOtherSessions = sessions.some((s) => !s.is_current);

  return (
    <VitalSurface testID="sessions-list-section" style={styles.card}>
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Smartphone size={18} color={palette.accentCyan} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {i18n.t("securityCentre.sessionsTitle")}
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          {i18n.t("securityCentre.sessionsSubtitle")}
        </Text>
      </View>

      {sessions.length === 0 ? (
        <EmptyState
          title="No active sessions loaded"
          description="Your active sign-in sessions appear here once synced."
        />
      ) : (
        sessions.map((session) => {
          const timestamp = session.last_used_at ?? session.created_at;
          const platformText = formatSessionPlatform(session.platform);
          const metaLine = [
            platformText,
            session.ip_prefix ? `IP ${session.ip_prefix}` : null,
            `Last used ${formatLocalDate(timestamp)} · ${formatLocalTime(timestamp)}`,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <VitalSurface
              key={session.id}
              elevated
              testID={`session-row-${session.id}`}
              style={styles.rowCard}
            >
              <View style={styles.rowTop}>
                <View style={styles.rowCopy}>
                  <View style={styles.labelRow}>
                    <Laptop size={15} color={palette.textSecondary} />
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flexShrink: 1 }]}>
                      {session.session_label || "VITAL Session"}
                    </Text>
                  </View>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{metaLine}</Text>
                </View>

                {session.is_current ? (
                  <Badge
                    testID={`session-current-badge-${session.id}`}
                    tone="lime"
                    label={i18n.t("securityCentre.thisDevice")}
                  />
                ) : (
                  <VitalButton
                    testID={`revoke-session-btn-${session.id}`}
                    label="Revoke"
                    variant="secondary"
                    compact
                    loading={revokingId === session.id}
                    disabled={revokingId !== null || revokingAll}
                    onPress={() => onRevokeSession(session.id)}
                  />
                )}
              </View>
            </VitalSurface>
          );
        })
      )}

      <VitalButton
        testID="sessions-sign-out-others-btn"
        label={i18n.t("securityCentre.signOutOthersBtn")}
        variant="secondary"
        loading={revokingAll}
        disabled={!hasOtherSessions || revokingId !== null}
        icon={<LogOut size={15} color={palette.textPrimary} />}
        onPress={onSignOutOtherDevices}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerBlock: { gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  rowCard: { gap: SPACING.xs },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
  rowCopy: { flex: 1, minWidth: 180, gap: 4 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
});
