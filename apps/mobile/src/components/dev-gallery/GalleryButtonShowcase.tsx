import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Heart, Plus, Sparkles } from "lucide-react-native";
import {
  AuraButtonBase,
  Card,
  GhostButton,
  IconButton,
  PrimaryButton,
  SecondaryButton,
  VitalButton,
} from "@/src/components/ui";
import {
  GALLERY_STATE_KEYS,
  type GallerySectionProps,
  type GalleryStateKey,
  showsState,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export const GALLERY_STATE_FLAGS: Readonly<
  Record<
    GalleryStateKey,
    {
      readonly label: string;
      readonly disabled?: boolean;
      readonly loading?: boolean;
      readonly focused?: boolean;
      readonly error?: string;
    }
  >
> = {
  default: { label: "Default" },
  disabled: { label: "Disabled", disabled: true },
  loading: { label: "Loading", loading: true },
  error: { label: "Error", error: "Action needs review" },
  focused: { label: "Focused", focused: true },
};

export function GalleryButtonShowcase({ activeStateFilter }: GallerySectionProps) {
  const { palette } = useTheme();
  const [pressCount, setPressCount] = useState(0);
  const visibleStates = GALLERY_STATE_KEYS.filter((k) => showsState(activeStateFilter, k));
  const bump = () => setPressCount((n) => n + 1);

  return (
    <Card variant="standard">
      <View style={styles.cardBody}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          BUTTON VARIANTS &amp; STATES ({pressCount} taps)
        </Text>
        {visibleStates.map((stateKey) => {
          const cfg = GALLERY_STATE_FLAGS[stateKey];
          return (
            <View key={stateKey} style={styles.stateGroup}>
              <Text style={[TYPE.caption, { color: palette.textMuted }]}>{cfg.label}</Text>
              <View style={styles.wrapRow}>
                <PrimaryButton
                  label="Primary"
                  compact
                  disabled={cfg.disabled}
                  loading={cfg.loading}
                  focused={cfg.focused}
                  error={cfg.error}
                  onPress={bump}
                />
                <SecondaryButton
                  label="Secondary"
                  compact
                  disabled={cfg.disabled}
                  loading={cfg.loading}
                  focused={cfg.focused}
                  error={Boolean(cfg.error)}
                  onPress={bump}
                />
                <GhostButton
                  label="Ghost"
                  compact
                  disabled={cfg.disabled}
                  loading={cfg.loading}
                  focused={cfg.focused}
                  error={Boolean(cfg.error)}
                  onPress={bump}
                />
                <IconButton
                  accessibilityLabel={`Heart ${cfg.label}`}
                  icon={<Heart size={18} color={palette.textPrimary} />}
                  disabled={cfg.disabled}
                  loading={cfg.loading}
                  focused={cfg.focused}
                  error={Boolean(cfg.error)}
                  onPress={bump}
                />
              </View>
            </View>
          );
        })}

        {showsState(activeStateFilter, "default") ? (
          <View style={styles.wrapRow}>
            <AuraButtonBase
              variant="ai"
              label="VITA AI Base"
              compact
              icon={<Sparkles size={15} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
              onPress={bump}
            />
            <VitalButton
              variant="secondary"
              label="VitalButton"
              compact
              icon={<Plus size={15} color={palette.textPrimary} />}
              onPress={bump}
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cardBody: { gap: SPACING.md },
  stateGroup: { gap: SPACING.xs },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
});
