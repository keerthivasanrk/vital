import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "@/src/components/ui/Chip";
import { SearchBar } from "@/src/components/ui/SearchBar";
import { useTheme } from "@/src/context/ThemeContext";
import {
  formatCoachLanguage,
  formatCoachSpecialty,
  formatOfferType,
} from "@/src/lib/copy";
import { formatInrFromPaise } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export const SPECIALTY_FILTERS = [
  "all",
  "strength",
  "running",
  "yoga",
  "nutrition",
  "fat_loss",
  "calisthenics",
] as const;

export const LANGUAGE_FILTERS = ["all", "en", "hi", "ta"] as const;

export const OFFER_TYPE_FILTERS = [
  "all",
  "coach_pass",
  "crew",
  "blueprint",
  "sprint",
  "session",
] as const;

export const MAX_PRICE_FILTERS: readonly (number | null)[] = [null, 1000, 2000, 3000];

export interface CoachFiltersPanelProps {
  readonly query: string;
  readonly onChangeQuery: (value: string) => void;
  readonly specialty: string;
  readonly onSelectSpecialty: (value: string) => void;
  readonly language: string;
  readonly onSelectLanguage: (value: string) => void;
  readonly offerType: string;
  readonly onSelectOfferType: (value: string) => void;
  readonly maxPriceInr: number | null;
  readonly onSelectMaxPriceInr: (value: number | null) => void;
}

export function CoachFiltersPanel({
  query,
  onChangeQuery,
  specialty,
  onSelectSpecialty,
  language,
  onSelectLanguage,
  offerType,
  onSelectOfferType,
  maxPriceInr,
  onSelectMaxPriceInr,
}: CoachFiltersPanelProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.container}>
      <SearchBar
        testID="coaches-search-input"
        value={query}
        onChangeText={onChangeQuery}
        placeholder="Search coaches, specialties, or plans..."
        accessibilityLabel="Search verified coaches"
      />

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SPECIALTY</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SPECIALTY_FILTERS.map((item) => (
          <Chip
            key={item}
            testID={`filter-specialty-${item}`}
            label={item === "all" ? "All Specialties" : formatCoachSpecialty(item)}
            selected={specialty === item}
            onPress={() => onSelectSpecialty(item)}
          />
        ))}
      </ScrollView>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>OFFER FORMAT</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {OFFER_TYPE_FILTERS.map((item) => (
          <Chip
            key={item}
            testID={`filter-offer-${item}`}
            label={item === "all" ? "All Formats" : formatOfferType(item)}
            selected={offerType === item}
            onPress={() => onSelectOfferType(item)}
          />
        ))}
      </ScrollView>

      <View style={styles.splitRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {LANGUAGE_FILTERS.map((lang) => (
            <Chip
              key={lang}
              testID={`filter-lang-${lang}`}
              label={lang === "all" ? "All Languages" : formatCoachLanguage(lang)}
              selected={language === lang}
              onPress={() => onSelectLanguage(lang)}
            />
          ))}
          {MAX_PRICE_FILTERS.map((cap) => (
            <Chip
              key={cap === null ? "all-price" : String(cap)}
              testID={`filter-price-${cap ?? "all"}`}
              label={cap === null ? "Any Price" : `Up to ${formatInrFromPaise(cap * 100)}`}
              selected={maxPriceInr === cap}
              onPress={() => onSelectMaxPriceInr(cap)}
            />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.sm },
  row: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  splitRow: { gap: SPACING.xs },
});
