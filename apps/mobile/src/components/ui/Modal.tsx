import React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AlertCircle, X } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { getAuraElevation, RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitalModalProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string;
  readonly children: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly loading?: boolean;
  readonly error?: string;
  readonly closeLabel?: string;
  readonly testID?: string;
}

export function VitalModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  loading = false,
  error,
  closeLabel = "Close dialog",
  testID,
}: VitalModalProps) {
  const { palette, reducedMotion } = useTheme();
  const errorText = error?.trim() ? error.trim() : null;
  const hasError = Boolean(errorText);
  const elevation = getAuraElevation(palette.mode, "floating");

  const handleClose = () => {
    triggerHaptic("selection");
    onClose();
  };

  return (
    <RNModal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.overlay}
      >
        <Pressable
          style={styles.backdrop}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />

        <View
          testID={testID}
          accessibilityViewIsModal
          accessibilityState={{ busy: loading }}
          style={[
            elevation,
            styles.dialog,
            {
              backgroundColor: palette.surface,
              borderColor: hasError ? palette.error : elevation.borderColor ?? palette.borderSubtle,
              borderWidth: hasError ? 2 : 1,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{title}</Text>
              {subtitle ? (
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{subtitle}</Text>
              ) : null}
            </View>
            <Pressable
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: palette.surfaceElevated, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <X size={18} color={palette.textPrimary} />
            </Pressable>
          </View>

          {errorText ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[styles.errorBanner, { backgroundColor: palette.errorSoft, borderColor: palette.error }]}
            >
              <AlertCircle size={16} color={palette.errorText} />
              <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>
                {errorText}
              </Text>
            </View>
          ) : null}

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>

          {loading ? (
            <View
              pointerEvents="none"
              style={[styles.loadingOverlay, { backgroundColor: palette.surface }]}
            >
              <ActivityIndicator size="small" color={palette.accentLimeText} />
            </View>
          ) : null}

          {footer ? (
            <View style={[styles.footer, { borderTopColor: palette.divider }]}>{footer}</View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

export { VitalModal as Modal };

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACING.lg },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.62)" },
  dialog: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "86%",
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    position: "relative",
    overflow: "hidden",
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  headerText: { flex: 1, gap: 2 },
  closeBtn: { width: 44, height: 44, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.xs + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  errorText: { flex: 1, fontWeight: "600" },
  scrollArea: { flexShrink: 1 },
  bodyContent: { gap: SPACING.md },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.72,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: { borderTopWidth: 1, paddingTop: SPACING.md, gap: SPACING.sm },
});