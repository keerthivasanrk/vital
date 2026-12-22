import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Droplets, Footprints, Shield } from "lucide-react-native";
import {
  AchievementCard,
  Avatar,
  Badge,
  type BadgeTone,
  Card,
  DemoBadge,
  ListRow,
  MacroTriple,
  NutrientBar,
  StatTile,
  TimelineItem,
} from "@/src/components/ui";
import { GalleryCardsAndRings } from "@/src/components/dev-gallery/GalleryCardsAndRings";
import {
  type GallerySectionProps,
  scaledTypeStyle,
  showsState,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

const BADGE_TONES: readonly BadgeTone[] = [
  "lime", "cyan", "ai", "info", "success", "warning", "error", "neutral",
] as const;

export function GalleryDataSection({
  fontScaleMultiplier,
  activeStateFilter,
}: GallerySectionProps) {
  const { palette } = useTheme();
  const [xpTotal, setXpTotal] = useState(1240);
  const [adaptedNote, setAdaptedNote] = useState<string | null>(null);

  const isDisabled = activeStateFilter === "disabled";
  const isLoading = activeStateFilter === "loading";
  const isFocused = activeStateFilter === "focused";
  const errMsg = activeStateFilter === "error" ? "Sync pending retry" : undefined;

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
        Surfaces, Progress &amp; Data
      </Text>

      <GalleryCardsAndRings
        fontScaleMultiplier={fontScaleMultiplier}
        activeStateFilter={activeStateFilter}
        xpTotal={xpTotal}
        onIncrementXp={(delta) => setXpTotal((v) => v + delta)}
      />

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>NUTRIENTS &amp; STATS</Text>
          <NutrientBar
            label="Protein"
            consumed={96}
            target={130}
            unit="g"
            color={palette.accentLime}
            confidence="ICMR-NIN 2024 · Direct Match"
          />
          <MacroTriple
            proteinG={96}
            proteinTargetG={130}
            carbsG={185}
            carbsTargetG={230}
            fatG={48}
            fatTargetG={65}
            loading={isLoading}
            error={errMsg}
          />
          <View style={styles.wrapRow}>
            <StatTile
              label="Hydration"
              value={1850}
              unit="ml"
              delta="+250 ml today"
              domain="flow"
              icon={<Droplets size={16} color={palette.accentCyan} />}
              disabled={isDisabled}
              loading={isLoading}
              focused={isFocused}
              error={errMsg}
              onPress={() => setXpTotal((v) => v + 10)}
              style={styles.tileFlex}
            />
            <StatTile
              label="Movement"
              value={8420}
              unit="steps"
              delta="Steady rhythm"
              domain="train"
              icon={<Footprints size={16} color={palette.warningText} />}
              style={styles.tileFlex}
            />
          </View>
        </View>
      </Card>

      <View style={styles.colGap}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>TIMELINE &amp; LIST ROWS</Text>
        <TimelineItem
          title="Afternoon Mobility Walk"
          subtitle="20 min outdoor movement"
          timeLabel="15:30"
          domain="train"
          bucket="now"
          status="overdue"
          xp={35}
          actionLabel="Verify"
          onAction={() => setAdaptedNote("Verified Afternoon Mobility Walk")}
          onAdapt={() => setAdaptedNote("Adapted to Express Home Session")}
          disabled={isDisabled}
          loading={isLoading}
          focused={isFocused}
          error={errMsg}
        />
        {showsState(activeStateFilter, "default") ? (
          <TimelineItem
            title="Morning Hydration Check-in"
            subtitle="500 ml logged"
            timeLabel="07:30"
            domain="flow"
            bucket="done"
            status="done"
            xp={15}
          />
        ) : null}
        {adaptedNote ? (
          <Text style={[TYPE.caption, { color: palette.successText }]}>{adaptedNote}</Text>
        ) : null}

        <Card variant="compact">
          <ListRow
            title="DPDP Health Consent"
            subtitle="Explicit, revocable user control"
            leading={<Shield size={18} color={palette.accentLimeText} />}
            trailingText="Granted"
            showChevron
            divider
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={errMsg}
            onPress={() => setAdaptedNote("Opened DPDP consent details")}
          />
          <ListRow
            title="ICMR-NIN 2024 Reference"
            subtitle="Deterministic nutrient targets"
            trailingText="Active"
          />
        </Card>
      </View>

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            AVATARS, BADGES &amp; MILESTONES
          </Text>
          <View style={styles.wrapRow}>
            <Avatar
              name="Asha Rao"
              size={56}
              rhythmDays={5}
              showBadge
              onPress={() => setXpTotal((v) => v + 5)}
            />
            <Avatar
              name="Vikram Sen"
              size={48}
              rhythmProgress={0.85}
              loading={isLoading}
              focused={isFocused}
            />
            <DemoBadge visible />
          </View>
          <View style={styles.wrapRow}>
            {BADGE_TONES.map((tone) => (
              <Badge key={tone} label={tone} tone={tone} />
            ))}
          </View>
          <AchievementCard
            title="Weekly Healthy Days"
            metric="6 / 7 Days"
            subtitle="Includes 1 planned recovery day at 100% Momentum"
            accent="lime"
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  colGap: { gap: SPACING.sm },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.md },
  tileFlex: { flexGrow: 1, minWidth: 140 },
});
