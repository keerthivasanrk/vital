import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Badge,
  BottomSheet,
  Card,
  Chip,
  PrimaryButton,
  SecondaryButton,
  SegmentedControl,
  Toggle,
  useToast,
  VitalModal,
} from "@/src/components/ui";
import {
  GALLERY_STATE_OPTIONS,
  type GallerySectionProps,
  type GalleryStateFilter,
  scaledTypeStyle,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

type GalleryThemeChoice = "dark" | "light";

const THEME_OPTIONS = [
  { value: "dark" as const, label: "Dark" },
  { value: "light" as const, label: "Light" },
] as const;

export interface GalleryControlsSectionProps extends GallerySectionProps {
  readonly previewFont200: boolean;
  readonly onToggleFont200: (enabled: boolean) => void;
  readonly onSelectStateFilter: (filter: GalleryStateFilter) => void;
  readonly sheetVisible: boolean;
  readonly onOpenSheet: () => void;
  readonly onCloseSheet: () => void;
  readonly modalVisible: boolean;
  readonly onOpenModal: () => void;
  readonly onCloseModal: () => void;
}

export function GalleryControlsSection({
  fontScaleMultiplier,
  activeStateFilter,
  previewFont200,
  onToggleFont200,
  onSelectStateFilter,
  sheetVisible,
  onOpenSheet,
  onCloseSheet,
  modalVisible,
  onOpenModal,
  onCloseModal,
}: GalleryControlsSectionProps) {
  const { palette, setModePreference } = useTheme();
  const { showToast } = useToast();
  const [toastStatus, setToastStatus] = useState<string | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetError, setSheetError] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState(false);

  const activeMode: GalleryThemeChoice = palette.mode;

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[TYPE.h2, scaledTypeStyle(TYPE.h2, fontScaleMultiplier), { color: palette.textPrimary }]}
      >
        Controls &amp; Overlays
      </Text>

      <Card variant="hero" domain="vita" elevated>
        <View style={styles.cardBody}>
          <View style={styles.headerRow}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Palette Mode</Text>
            <Badge
              label={previewFont200 ? "Scale 200%" : "Scale 100%"}
              tone={previewFont200 ? "ai" : "neutral"}
            />
          </View>

          <SegmentedControl
            accessibilityLabel="Gallery palette mode"
            options={THEME_OPTIONS}
            value={activeMode}
            onChange={(next) => setModePreference(next)}
          />

          <Toggle
            testID="gallery-font200-toggle"
            label="200% Font Scale Preview"
            subtitle="Inspect typography wrapping and touch target resilience"
            value={previewFont200}
            onValueChange={onToggleFont200}
          />

          <View style={[styles.specimenBox, { borderColor: palette.borderSubtle }]}>
            <Text
              testID="gallery-scale-specimen"
              style={[
                TYPE.bodyStrong,
                scaledTypeStyle(TYPE.bodyStrong, fontScaleMultiplier),
                { color: palette.textPrimary },
              ]}
            >
              Dynamic scale specimen ({previewFont200 ? "200%" : "100%"})
            </Text>
            <Text
              style={[
                TYPE.secondary,
                scaledTypeStyle(TYPE.secondary, fontScaleMultiplier),
                { color: palette.textSecondary },
              ]}
            >
              Multi-line copy wraps cleanly inside Aura cards without clipping.
            </Text>
          </View>

          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>STATE FILTER</Text>
          <View style={styles.wrapRow}>
            {GALLERY_STATE_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={activeStateFilter === opt.value}
                onPress={() => onSelectStateFilter(opt.value)}
              />
            ))}
          </View>

          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>INTERACTIVE OVERLAYS</Text>
          <View style={styles.wrapRow}>
            <PrimaryButton
              label="Trigger Toast"
              compact
              onPress={() =>
                showToast({
                  tone: "success",
                  message: "Saved meal to FUEL",
                  actionLabel: "Undo",
                  onAction: () => setToastStatus("Toast Undo triggered"),
                })
              }
            />
            <SecondaryButton
              label="Info Toast"
              compact
              onPress={() =>
                showToast({
                  tone: "info",
                  message: "Planned recovery counts at 100%",
                })
              }
            />
            <SecondaryButton label="Open BottomSheet" compact onPress={onOpenSheet} />
            <SecondaryButton label="Open VitalModal" compact onPress={onOpenModal} />
          </View>

          {toastStatus ? (
            <Text style={[TYPE.caption, { color: palette.successText }]}>{toastStatus}</Text>
          ) : null}
        </View>
      </Card>

      <BottomSheet
        testID="gallery-bottom-sheet"
        visible={sheetVisible}
        onClose={onCloseSheet}
        title="Aura BottomSheet Preview"
        subtitle="Dynamic sizing with loading and error slots"
        loading={sheetLoading}
        error={sheetError ? "Sample sheet validation notice." : undefined}
      >
        <Toggle label="Simulate loading" value={sheetLoading} onValueChange={setSheetLoading} />
        <Toggle label="Simulate error" value={sheetError} onValueChange={setSheetError} />
        <PrimaryButton label="Done" compact onPress={onCloseSheet} />
      </BottomSheet>

      <VitalModal
        testID="gallery-vital-modal"
        visible={modalVisible}
        onClose={onCloseModal}
        title="Confirm Blueprint Change"
        subtitle="VITA always asks confirmation before plan updates"
        loading={modalLoading}
        error={modalError ? "Sample modal warning notice." : undefined}
        footer={
          <View style={styles.modalFooter}>
            <SecondaryButton label="Cancel" compact onPress={onCloseModal} />
            <PrimaryButton label="Confirm" compact onPress={onCloseModal} />
          </View>
        }
      >
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Switch Thursday strength session to Express Home Session (20 min).
        </Text>
        <Toggle label="Simulate modal busy" value={modalLoading} onValueChange={setModalLoading} />
        <Toggle label="Simulate modal error" value={modalError} onValueChange={setModalError} />
      </VitalModal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  cardBody: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  specimenBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
  },
  modalFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: SPACING.sm,
  },
});
