import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useVitaMemoryState } from "@/src/components/vita/useVitaMemoryState";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachMemoryItem } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function VitaMemoryManagerScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useVitaMemoryState();
  const { loadMemories } = state;

  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [editingItem, setEditingItem] = useState<CoachMemoryItem | null>(null);
  const [editValue, setEditValue] = useState("");

  useFocusEffect(
    useCallback(() => {
      void loadMemories();
    }, [loadMemories])
  );

  async function handleAdd(): Promise<void> {
    const ok = await state.addMemory(newKey, newValue);
    if (ok) {
      setNewKey("");
      setNewValue("");
    }
  }

  async function handleSaveEdit(): Promise<void> {
    if (!editingItem) return;
    const ok = await state.editMemory(editingItem.id, editValue);
    if (ok) {
      setEditingItem(null);
      setEditValue("");
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Banner
        tone="safety"
        testID="vita-memory-privacy-banner"
        title="Explicit Memory Control"
        message="VITA stores memories only after your approval"
      />

      {state.errorMsg ? (
        <ErrorBanner message={state.errorMsg} onRetry={() => void loadMemories()} />
      ) : null}

      <VitalSurface elevated testID="vita-memory-add-card" style={styles.addCard}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Add Approved Memory</Text>
        <VitalInput
          label="Preference Key"
          testID="vita-memory-key-input"
          placeholder="e.g. diet_exclude or equipment"
          value={newKey}
          onChangeText={setNewKey}
        />
        <VitalInput
          label="Memory Value"
          testID="vita-memory-value-input"
          placeholder="e.g. Prefers egg-free South Indian breakfasts"
          value={newValue}
          onChangeText={setNewValue}
        />
        <VitalButton
          variant="ai"
          testID="vita-memory-add-btn"
          loading={state.busy}
          label="Add Memory"
          icon={<Plus size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
          onPress={() => void handleAdd()}
        />
      </VitalSurface>

      {!state.loading && state.memories.length === 0 ? (
        <EmptyState
          title={i18n.t("vita.memoryTitle")}
          description={i18n.t("vita.memoryEmpty")}
          accent="ai"
        />
      ) : (
        state.memories.map((mem) => (
          <VitalSurface key={mem.id} testID={`vita-memory-item-${mem.id}`} style={styles.memCard}>
            <View style={styles.memTextWrap}>
              <Text style={[TYPE.caption, { color: palette.accentAIText, fontWeight: "700" }]}>
                {mem.memory_key}
              </Text>
              <Text style={[TYPE.body, { color: palette.textPrimary }]}>{mem.memory_value}</Text>
            </View>
            <View style={styles.rowActions}>
              <Pressable
                testID={`vita-memory-edit-${mem.id}`}
                onPress={() => {
                  setEditingItem(mem);
                  setEditValue(mem.memory_value);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Edit memory ${mem.memory_key}`}
                style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Pencil size={16} color={palette.textPrimary} />
              </Pressable>
              <Pressable
                testID={`vita-memory-delete-${mem.id}`}
                onPress={() => void state.removeMemory(mem.id)}
                disabled={state.busy}
                accessibilityRole="button"
                accessibilityLabel={`Delete memory ${mem.memory_key}`}
                style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Trash2 size={16} color={palette.errorText} />
              </Pressable>
            </View>
          </VitalSurface>
        ))
      )}

      <VitalBottomSheet
        visible={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Edit Approved Memory"
        subtitle={editingItem?.memory_key}
      >
        <VitalInput
          label="Memory Value"
          testID="vita-memory-edit-input"
          value={editValue}
          onChangeText={setEditValue}
        />
        <View style={styles.sheetActions}>
          <VitalButton
            compact
            variant="ai"
            loading={state.busy}
            testID="vita-memory-edit-save-btn"
            label={i18n.t("common.save")}
            onPress={() => void handleSaveEdit()}
          />
          <VitalButton
            compact
            variant="ghost"
            label={i18n.t("common.cancel")}
            onPress={() => setEditingItem(null)}
          />
        </View>
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  addCard: { gap: SPACING.sm },
  memCard: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  memTextWrap: { flex: 1, gap: 2 },
  rowActions: { flexDirection: "row", gap: SPACING.xs + 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetActions: { flexDirection: "row", gap: SPACING.sm },
});
