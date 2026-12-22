import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Card,
  Chip,
  SearchBar,
  SegmentedControl,
  SettingsRow,
  Slider,
  Stepper,
  Toggle,
  VitalInput,
} from "@/src/components/ui";
import {
  GALLERY_STATE_FLAGS,
  GalleryButtonShowcase,
} from "@/src/components/dev-gallery/GalleryButtonShowcase";
import {
  GALLERY_STATE_KEYS,
  type GallerySectionProps,
  scaledTypeStyle,
  showsState,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { type AuraDomain, SPACING, TYPE } from "@/src/theme/tokens";

const DOMAIN_CHIPS: readonly { readonly domain: AuraDomain; readonly label: string }[] = [
  { domain: "fuel", label: "Fuel" },
  { domain: "flow", label: "Flow" },
  { domain: "train", label: "Train" },
  { domain: "rest", label: "Rest" },
  { domain: "vita", label: "VITA" },
] as const;

const SEGMENT_DEMO_OPTIONS = [
  { value: "gym" as const, label: "Gym" },
  { value: "home" as const, label: "Home" },
  { value: "yoga" as const, label: "Yoga" },
] as const;

type DemoWorkoutMode = "gym" | "home" | "yoga";

export function GalleryInputsSection({
  fontScaleMultiplier,
  activeStateFilter,
}: GallerySectionProps) {
  const { palette } = useTheme();
  const [selectedDomain, setSelectedDomain] = useState<AuraDomain>("fuel");
  const [workoutMode, setWorkoutMode] = useState<DemoWorkoutMode>("home");
  const [toggleOn, setToggleOn] = useState(true);
  const [rowSwitch, setRowSwitch] = useState(false);
  const [waterMl, setWaterMl] = useState(1500);
  const [katoriCount, setKatoriCount] = useState(2);
  const [query, setQuery] = useState("Dal Tadka");
  const [noteInput, setNoteInput] = useState("");
  const [chipCount, setChipCount] = useState(0);

  const visibleExtraStates = GALLERY_STATE_KEYS.filter(
    (k) => k !== "default" && showsState(activeStateFilter, k)
  );
  const isDisabled = activeStateFilter === "disabled";
  const isLoading = activeStateFilter === "loading";
  const isFocused = activeStateFilter === "focused";
  const isError = activeStateFilter === "error";

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[
          TYPE.h2,
          scaledTypeStyle(TYPE.h2, fontScaleMultiplier),
          { color: palette.textPrimary },
        ]}
      >
        Buttons &amp; Inputs
      </Text>

      <GalleryButtonShowcase
        fontScaleMultiplier={fontScaleMultiplier}
        activeStateFilter={activeStateFilter}
      />

      <Card variant="standard">
        <View style={styles.cardBody}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            CHIPS &amp; SEGMENTED ({chipCount})
          </Text>
          <View style={styles.wrapRow}>
            {DOMAIN_CHIPS.map((item) => (
              <Chip
                key={item.domain}
                domain={item.domain}
                label={item.label}
                selected={selectedDomain === item.domain}
                onPress={() => setSelectedDomain(item.domain)}
              />
            ))}
          </View>
          {visibleExtraStates.map((stateKey) => {
            const cfg = GALLERY_STATE_FLAGS[stateKey];
            return (
              <Chip
                key={`chip-${stateKey}`}
                label={`Chip ${cfg.label}`}
                disabled={cfg.disabled}
                loading={cfg.loading}
                focused={cfg.focused}
                error={cfg.error}
                onPress={() => setChipCount((c) => c + 1)}
              />
            );
          })}
          <SegmentedControl
            accessibilityLabel="Workout modality"
            options={SEGMENT_DEMO_OPTIONS}
            value={workoutMode}
            onChange={setWorkoutMode}
            disabled={isDisabled}
            focused={isFocused}
            error={isError ? "Select an available modality" : false}
          />
        </View>
      </Card>

      <Card variant="standard">
        <View style={styles.cardBody}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            TOGGLE, SLIDER, STEPPER &amp; SEARCH
          </Text>
          <Toggle
            label="Morning check-in reminder"
            subtitle="Gentle nudge during active hours"
            value={toggleOn}
            onValueChange={setToggleOn}
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={isError ? "Preference sync paused" : false}
          />
          <SettingsRow
            title="Quiet Hours Enforcement"
            subtitle="22:30 to 07:00"
            switchValue={rowSwitch}
            onSwitchChange={setRowSwitch}
          />
          <Slider
            label="Hydration Target"
            value={waterMl}
            onChange={setWaterMl}
            min={500}
            max={3500}
            step={250}
            unit="ml"
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={isError ? "Target out of range" : false}
          />
          <Stepper
            label="Medium Katori Servings"
            value={katoriCount}
            onChange={setKatoriCount}
            min={1}
            max={6}
            step={1}
            unit="katori"
            rangeCaption="1 to 6 servings"
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={isError ? "Check serving bound" : false}
          />
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search ICMR-NIN / USDA foods..."
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={isError ? "Catalog offline" : false}
          />
          <VitalInput
            label="Session Note"
            placeholder="Optional recovery reflection..."
            value={noteInput}
            onChangeText={setNoteInput}
            error={isError ? "Note too long" : null}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  cardBody: { gap: SPACING.md },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.sm },
});
