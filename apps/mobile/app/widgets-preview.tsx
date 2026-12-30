import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, EyeOff, RefreshCw, Smartphone } from "lucide-react-native";
import { WidgetPreviewCard } from "@/src/components/gamification/WidgetPreviewCard";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  getCachedWidgetPayload,
  getWidgetExtensionStatus,
  type SanitizedWidgetPayload,
  syncWidgetSnapshotCache,
} from "@/src/lib/sensors/widgetBridge";
import { trackTelemetryEvent } from "@/src/lib/telemetry";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function WidgetsPreviewScreen() {
  const router = useRouter();
  const toast = useOptionalToast();
  const { palette } = useTheme();
  const [loading, setLoading] = useState(true);
  const [loggingWater, setLoggingWater] = useState(false);
  const [payload, setPayload] = useState<SanitizedWidgetPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const extStatus = getWidgetExtensionStatus();

  const loadSnapshot = useCallback(async () => {
    setErrorMsg(null);
    try {
      const snapshot = await vitalClient.getWidgetSnapshot();
      const sanitized = await syncWidgetSnapshotCache(snapshot);
      setPayload(sanitized);
    } catch (err) {
      const cached = await getCachedWidgetPayload();
      if (cached) {
        setPayload(cached);
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not load widget snapshot.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSnapshot();
    }, [loadSnapshot])
  );

  async function handleQuickWater(): Promise<void> {
    if (loggingWater) return;
    setLoggingWater(true);
    setErrorMsg(null);
    try {
      await vitalClient.logHydration(250, "Live Activity Quick Pill");
      trackTelemetryEvent("water_logged", { surface: "widgets_preview", source: "widget_pill" });
      toast?.showToast({
        tone: "success",
        message: payload?.noNumbersMode ? "Hydration check-in logged." : "Logged 250 ml water.",
      });
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log hydration from widget.");
    } finally {
      setLoggingWater(false);
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="widgets-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Widgets &amp; Live Activities</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Compact Aura previews · honors No-Numbers Mode
          </Text>
        </View>
        <IconButton
          testID="widgets-refresh-btn"
          variant="secondary"
          accessibilityLabel="Refresh widget snapshot"
          icon={<RefreshCw size={18} color={palette.textPrimary} />}
          onPress={() => void loadSnapshot()}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.badgeRow}>
          <Badge
            testID="widgets-dev-build-badge"
            tone={extStatus.requiresDevBuild ? "warning" : "lime"}
            icon={<Smartphone size={12} color={extStatus.requiresDevBuild ? palette.warningText : palette.accentLimeText} />}
            label={extStatus.badgeLabel}
          />
          {payload?.noNumbersMode ? (
            <Badge
              testID="widgets-no-numbers-badge"
              tone="ai"
              icon={<EyeOff size={12} color={palette.accentAIText} />}
              label="No-Numbers Mode"
            />
          ) : null}
        </View>

        {extStatus.requiresDevBuild ? (
          <Banner
            testID="widgets-dev-build-banner"
            tone="info"
            title="OS Extension Preview"
            message={extStatus.disclosure}
          />
        ) : null}

        {payload?.noNumbersMode ? (
          <Banner
            testID="widgets-no-numbers-banner"
            tone="safety"
            title="No-Numbers Mode Active"
            message="Calorie, hydration volume, and percentage figures stay hidden on home widgets and lock-screen previews."
          />
        ) : null}

        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadSnapshot()} /> : null}

        {loading && !payload ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : payload ? (
          <WidgetPreviewCard
            payload={payload}
            loggingWater={loggingWater}
            onQuickWater={() => void handleQuickWater()}
            onOpenWorkout={() => router.push("/train")}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  headerText: { flex: 1, gap: 2 },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.md, paddingBottom: 40 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
