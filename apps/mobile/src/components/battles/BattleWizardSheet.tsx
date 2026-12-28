import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyRound, Swords } from "lucide-react-native";
import {
  BattleWizardOptions,
  type ChaserPickerItem,
  ETHICAL_BATTLE_CATEGORIES,
} from "@/src/components/battles/BattleWizardOptions";
import { Badge } from "@/src/components/ui/Badge";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  BattleCategory,
  BattleVisibility,
  CreateBattleInput,
  HandicapMode,
} from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

export { ETHICAL_BATTLE_CATEGORIES, type ChaserPickerItem };

interface BattleWizardSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly busy: boolean;
  readonly sheetError: string | null;
  readonly chasers: readonly ChaserPickerItem[];
  readonly onCreateBattle: (input: CreateBattleInput) => void;
  readonly onJoinByCode: (inviteCode: string) => void;
}

export function BattleWizardSheet({
  visible,
  onClose,
  busy,
  sheetError,
  chasers,
  onCreateBattle,
  onJoinByCode,
}: BattleWizardSheetProps) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<BattleCategory>("consistency");
  const [visibility, setVisibility] = useState<BattleVisibility>("private");
  const [handicapMode, setHandicapMode] = useState<HandicapMode>("improvement");
  const [selectedInvitees, setSelectedInvitees] = useState<readonly string[]>([]);
  const [joinCode, setJoinCode] = useState("");

  function toggleInvitee(uid: string): void {
    setSelectedInvitees((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  function handleCreate(): void {
    const trimmed = title.trim();
    if (trimmed.length < 3 || busy) return;
    onCreateBattle({
      title: trimmed,
      category,
      visibility,
      handicap_mode: handicapMode,
      duration_days: 7,
      invitee_user_ids: selectedInvitees,
    });
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Create or Join 7-Day Battle"
      subtitle="Ethical habit & performance challenges — private by default"
    >
      {sheetError ? <ErrorBanner message={sheetError} /> : null}

      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <View style={styles.sectionTitle}>
          <KeyRound size={15} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Join with Code</Text>
        </View>
        <View style={styles.joinRow}>
          <View style={{ flex: 1 }}>
            <VitalInput
              testID="join-battle-code-input"
              placeholder="e.g. BAT-ABCD1234"
              value={joinCode}
              onChangeText={setJoinCode}
              autoCapitalize="characters"
            />
          </View>
          <VitalButton
            testID="join-battle-code-btn"
            label="Join Code"
            variant="secondary"
            compact
            disabled={busy || joinCode.trim().length < 3}
            onPress={() => onJoinByCode(joinCode.trim().toUpperCase())}
          />
        </View>
      </VitalSurface>

      <VitalInput
        testID="wizard-battle-title-input"
        label="Battle Title"
        placeholder="7-Day Consistency Push"
        value={title}
        onChangeText={setTitle}
      />

      <BattleWizardOptions
        category={category}
        onSelectCategory={setCategory}
        visibility={visibility}
        onSelectVisibility={setVisibility}
        handicapMode={handicapMode}
        onSelectHandicapMode={setHandicapMode}
        chasers={chasers}
        selectedInvitees={selectedInvitees}
        onToggleInvitee={toggleInvitee}
      />

      <Badge tone="neutral" label="Habit, movement, hydration & strength battles only" />

      <VitalButton
        testID="wizard-create-battle-btn"
        label="Start 7-Day Battle"
        loading={busy}
        disabled={title.trim().length < 3}
        icon={<Swords size={16} color={palette.accentLimeInk} />}
        onPress={handleCreate}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  joinRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
