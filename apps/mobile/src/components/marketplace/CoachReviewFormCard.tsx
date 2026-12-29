import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Star } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachReviewFormCardProps {
  readonly enrollmentId: string;
  readonly onSubmitted: () => Promise<void> | void;
}

export function CoachReviewFormCard({
  enrollmentId,
  onSubmitted,
}: CoachReviewFormCardProps) {
  const { palette } = useTheme();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(): Promise<void> {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await vitalClient.submitCoachReview({
        enrollment_id: enrollmentId,
        rating,
        comment: comment.trim(),
      });
      setSubmitted(true);
      setComment("");
      await onSubmitted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <VitalSurface testID="review-submitted-banner">
        <Text style={[TYPE.secondary, { color: palette.successText }]}>
          Thank you — your verified-client review has been published.
        </Text>
      </VitalSurface>
    );
  }

  return (
    <VitalSurface testID="review-submit-card" style={styles.card}>
      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
        Rate Your Coaching Experience
      </Text>
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= rating;
          return (
            <Pressable
              key={star}
              testID={`review-star-${star}`}
              onPress={() => setRating(star)}
              accessibilityRole="button"
              accessibilityLabel={`Rate ${formatNumber(star)} out of 5`}
              accessibilityState={{ selected: rating === star }}
              style={[
                styles.starBtn,
                {
                  backgroundColor: active ? palette.accentLimeSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentLimeText : palette.borderSubtle,
                },
              ]}
            >
              <Star
                size={18}
                color={active ? palette.accentLimeText : palette.textMuted}
                fill={active ? palette.accentLimeText : "transparent"}
              />
            </Pressable>
          );
        })}
        <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
          {formatNumber(rating)}/5
        </Text>
      </View>

      <VitalInput
        testID="review-comment-input"
        label="Verified Review"
        placeholder="Share how clear, supportive, and realistic the guidance felt..."
        value={comment}
        onChangeText={setComment}
        multiline
        error={errorMsg}
      />

      <VitalButton
        testID="review-submit-btn"
        label="Submit Verified Review"
        variant="secondary"
        compact
        loading={submitting}
        onPress={() => void handleSubmit()}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  starsRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  starBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
