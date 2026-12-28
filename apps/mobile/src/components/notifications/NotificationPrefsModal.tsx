import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { VitalModal } from "@/src/components/ui/Modal";
import { SegmentedControl, type SegmentedOption } from "@/src/components/ui/SegmentedControl";
import { Stepper } from "@/src/components/ui/Stepper";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  NotificationPreferencesResponse,
  NotificationPreferencesUpdateInput,
  NotificationTone,
} from "@/src/lib/api";
import { formatNotificationTone } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

type CategoryToggleKey =
  | "hydration_reminders" | "meal_reminders" | "workout_reminders" | "recovery_reminders"
  | "checkin_reminders" | "battle_notifications" | "social_notifications"
  | "coach_notifications" | "daily_drop_notifications" | "weekly_weighin_reminders";

const CATEGORY_TOGGLES: readonly {
  readonly key: CategoryToggleKey;
  readonly label: string;
  readonly subtitle: string;
}[] = [
  { key: "hydration_reminders", label: "Hydration", subtitle: "Climate-aware sip reminders" },
  { key: "meal_reminders", label: "Meals", subtitle: "Gentle FUEL check-in windows" },
  { key: "workout_reminders", label: "Workouts", subtitle: "Training slot nudges in TRAIN" },
  { key: "recovery_reminders", label: "Recovery", subtitle: "Sleep & planned recovery cues" },
  { key: "checkin_reminders", label: "Check-Ins", subtitle: "Evening reflection with VITA" },
  { key: "battle_notifications", label: "Battles", subtitle: "Opt-in 7-day Battle updates" },
  { key: "social_notifications", label: "Social", subtitle: "Crew & Chaser Cheers on Pulse" },
  { key: "coach_notifications", label: "Coach", subtitle: "VITA & Verified Coach replies" },
  { key: "daily_drop_notifications", label: "Daily Drop", subtitle: "Bounded daily XP spark notice" },
  { key: "weekly_weighin_reminders", label: "Optional Weekly Check-in", subtitle: "Private measurement reminder" },
];

const TONE_OPTIONS: readonly SegmentedOption<NotificationTone>[] = [
  { value: "gentle", label: formatNotificationTone("gentle") },
  { value: "direct", label: formatNotificationTone("direct") },
  { value: "quiet", label: formatNotificationTone("quiet") },
];

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function normalizeTone(raw?: string): NotificationTone {
  return raw === "direct" || raw === "quiet" ? raw : "gentle";
}

function initialDraft(prefs: NotificationPreferencesResponse | null): NotificationPreferencesUpdateInput {
  return {
    hydration_reminders: prefs?.hydration_reminders ?? true,
    meal_reminders: prefs?.meal_reminders ?? true,
    workout_reminders: prefs?.workout_reminders ?? true,
    recovery_reminders: prefs?.recovery_reminders ?? true,
    checkin_reminders: prefs?.checkin_reminders ?? true,
    battle_notifications: prefs?.battle_notifications ?? true,
    social_notifications: prefs?.social_notifications ?? true,
    coach_notifications: prefs?.coach_notifications ?? true,
    daily_drop_notifications: prefs?.daily_drop_notifications ?? true,
    weekly_weighin_reminders: prefs?.weekly_weighin_reminders ?? false,
  };
}

export interface NotificationPrefsModalProps {
  readonly visible: boolean;
  readonly prefs: NotificationPreferencesResponse | null;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onSave: (payload: NotificationPreferencesUpdateInput) => void;
}

function NotificationPrefsModalBody({
  prefs,
  saving,
  onClose,
  onSave,
}: Omit<NotificationPrefsModalProps, "visible">) {
  const { palette } = useTheme();
  const [draft, setDraft] = useState<NotificationPreferencesUpdateInput>(() => initialDraft(prefs));
  const [quietStart, setQuietStart] = useState(() => prefs?.quiet_hours_start || "22:30");
  const [quietEnd, setQuietEnd] = useState(() => prefs?.quiet_hours_end || "07:00");
  const [cap, setCap] = useState(() => Math.min(8, Math.max(1, prefs?.daily_cap || 4)));
  const [tone, setTone] = useState<NotificationTone>(() => normalizeTone(prefs?.preferred_tone));
  const [smartSuppression, setSmartSuppression] = useState(() => prefs?.smart_suppression_enabled ?? true);
  const [validationError, setValidationError] = useState<string | undefined>(undefined);

  function handleSave(): void {
    const startTrim = quietStart.trim();
    const endTrim = quietEnd.trim();
    if (!HHMM_RE.test(startTrim) || !HHMM_RE.test(endTrim)) {
      setValidationError("Enter quiet hours in 24-hour HH:MM format (for example 22:30 and 07:00).");
      return;
    }
    setValidationError(undefined);
    onSave({
      ...draft,
      preferred_tone: tone,
      daily_cap: Math.min(8, Math.max(1, cap)),
      quiet_hours_start: startTrim,
      quiet_hours_end: endTrim,
      smart_suppression_enabled: smartSuppression,
    });
  }

  return (
    <VitalModal
      testID="notification-prefs-modal"
      visible
      onClose={onClose}
      title="Notification Preferences"
      subtitle="Control tone, daily cap, quiet hours, and categories"
      error={validationError}
      loading={saving}
      footer={
        <View style={styles.footerRow}>
          <VitalButton testID="pref-cancel-btn" label="Cancel" variant="ghost" compact onPress={onClose} />
          <VitalButton testID="pref-save-btn" label="Save Preferences" compact loading={saving} onPress={handleSave} style={{ flex: 1 }} />
        </View>
      }
    >
      <View style={styles.section}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>NOTIFICATION TONE</Text>
        <SegmentedControl
          testID="pref-tone-selector"
          accessibilityLabel="Notification Tone"
          options={TONE_OPTIONS}
          value={tone}
          onChange={setTone}
        />
      </View>

      <Stepper
        testID="pref-daily-cap-stepper"
        label="Daily Cap"
        value={cap}
        min={1}
        max={Math.min(8, prefs?.hard_daily_cap_limit || 8)}
        step={1}
        unit="per day"
        rangeCaption="1 to 8 reminders per day (default 4)"
        onChange={setCap}
      />

      <View style={styles.section}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>QUIET HOURS (24H)</Text>
        <View style={styles.quietRow}>
          <View style={styles.quietCol}>
            <VitalInput
              testID="pref-quiet-start-input"
              label="Quiet Start"
              value={quietStart}
              onChangeText={setQuietStart}
              placeholder="22:30"
              maxLength={5}
            />
          </View>
          <View style={styles.quietCol}>
            <VitalInput
              testID="pref-quiet-end-input"
              label="Quiet End"
              value={quietEnd}
              onChangeText={setQuietEnd}
              placeholder="07:00"
              maxLength={5}
            />
          </View>
        </View>
      </View>

      <Toggle
        testID="pref-smart-suppression-toggle"
        label="Smart Suppression"
        subtitle="Automatically pause nudges when you already logged or hit your goal"
        value={smartSuppression}
        onValueChange={setSmartSuppression}
      />

      <View style={styles.section}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>CATEGORIES</Text>
        <View style={styles.toggleList}>
          {CATEGORY_TOGGLES.map((item) => (
            <Toggle
              key={item.key}
              testID={`pref-toggle-${item.key}`}
              label={item.label}
              subtitle={item.subtitle}
              value={Boolean(draft[item.key])}
              onValueChange={(val) => setDraft((prev) => ({ ...prev, [item.key]: val }))}
            />
          ))}
        </View>
      </View>
    </VitalModal>
  );
}

export function NotificationPrefsModal({ visible, ...rest }: NotificationPrefsModalProps) {
  if (!visible) return null;
  return <NotificationPrefsModalBody {...rest} />;
}

const styles = StyleSheet.create({
  section: { gap: SPACING.xs + 2 },
  quietRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  quietCol: { flex: 1, minWidth: 120 },
  toggleList: { gap: SPACING.xs + 2 },
  footerRow: { flexDirection: "row", gap: SPACING.sm, alignItems: "center" },
});
