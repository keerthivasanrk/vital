import React, { useCallback, useEffect, useMemo, useRef } from "react";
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
import { ReduceMotion } from "react-native-reanimated";
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
  useBottomSheetModalInternal,
} from "@gorhom/bottom-sheet";
import { AlertCircle, X } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface BottomSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title?: string;
  readonly subtitle?: string;
  readonly children: React.ReactNode;
  readonly snapPoints?: readonly (string | number)[];
  readonly maxHeight?: number;
  readonly loading?: boolean;
  readonly error?: string;
  readonly testID?: string;
}

export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  snapPoints,
  maxHeight,
  loading = false,
  error,
  testID,
}: BottomSheetProps) {
  const { palette, reducedMotion } = useTheme();
  const modalInternal = useBottomSheetModalInternal(true);
  const sheetRef = useRef<BottomSheetModal>(null);
  const wasVisibleRef = useRef(false);
  const dismissingFromPropRef = useRef(false);

  const canUseNativeSheet =
    Boolean(modalInternal && typeof modalInternal.hostName === "string") && Platform.OS !== "web";
  const resolvedSnapPoints = useMemo(
    () => (snapPoints && snapPoints.length > 0 ? [...snapPoints] : undefined),
    [snapPoints]
  );
  const errorText = error?.trim() ? error.trim() : null;

  useEffect(() => {
    if (!canUseNativeSheet) return;
    if (visible) {
      wasVisibleRef.current = true;
      dismissingFromPropRef.current = false;
      sheetRef.current?.present();
    } else if (wasVisibleRef.current) {
      wasVisibleRef.current = false;
      dismissingFromPropRef.current = true;
      sheetRef.current?.dismiss();
    }
  }, [canUseNativeSheet, visible]);

  const handleDismiss = useCallback(() => {
    wasVisibleRef.current = false;
    if (dismissingFromPropRef.current) {
      dismissingFromPropRef.current = false;
      return;
    }
    onClose();
  }, [onClose]);

  const handleRequestClose = useCallback(() => {
    triggerHaptic("selection");
    if (canUseNativeSheet) {
      sheetRef.current?.dismiss();
      return;
    }
    onClose();
  }, [canUseNativeSheet, onClose]);

  const renderBackdrop = useCallback(
    (backdropProps: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...backdropProps}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
        opacity={0.58}
      />
    ),
    []
  );

  const closeButton = (
    <Pressable
      onPress={handleRequestClose}
      accessibilityRole="button"
      accessibilityLabel="Close"
      style={({ pressed }) => [
        styles.closeBtn,
        { backgroundColor: palette.surfaceElevated, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <X size={18} color={palette.textPrimary} />
    </Pressable>
  );

  const sheetContent = (
    <View style={styles.innerWrap} accessibilityState={{ busy: loading }}>
      {title || subtitle ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            {title ? <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{title}</Text> : null}
            {subtitle ? <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{subtitle}</Text> : null}
          </View>
          {closeButton}
        </View>
      ) : (
        <View style={styles.closeOnlyRow}>{closeButton}</View>
      )}

      {errorText ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorBanner, { backgroundColor: palette.errorSoft, borderColor: palette.error }]}
        >
          <AlertCircle size={16} color={palette.errorText} />
          <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>{errorText}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={palette.accentLimeText} />
        </View>
      ) : null}

      <ScrollView
        style={maxHeight ? { maxHeight } : undefined}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );

  if (!canUseNativeSheet) {
    return (
      <RNModal
        visible={visible}
        transparent
        animationType={reducedMotion ? "none" : "slide"}
        onRequestClose={onClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <Pressable
            style={styles.backdrop}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
          />
          <View
            testID={testID}
            style={[
              styles.fallbackSheet,
              {
                maxHeight: maxHeight ?? "88%",
                backgroundColor: palette.surface,
                borderColor: palette.borderSubtle,
              },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: palette.borderSubtle }]} />
            {sheetContent}
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    );
  }

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={resolvedSnapPoints}
      enableDynamicSizing={!resolvedSnapPoints}
      maxDynamicContentSize={maxHeight}
      enablePanDownToClose
      onDismiss={handleDismiss}
      animateOnMount={!reducedMotion}
      overrideReduceMotion={reducedMotion ? ReduceMotion.Always : ReduceMotion.System}
      animationConfigs={reducedMotion ? { duration: 0, reduceMotion: ReduceMotion.Always } : undefined}
      backdropComponent={renderBackdrop}
      backgroundStyle={[styles.nativeBg, { backgroundColor: palette.surface, borderColor: palette.borderSubtle }]}
      handleIndicatorStyle={[styles.nativeHandle, { backgroundColor: palette.borderSubtle }]}
    >
      <BottomSheetView testID={testID} style={styles.nativeContainer}>
        {sheetContent}
      </BottomSheetView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.58)" },
  fallbackSheet: { borderTopLeftRadius: RADII.xl, borderTopRightRadius: RADII.xl, borderTopWidth: 1, paddingHorizontal: SPACING.xl, paddingTop: SPACING.md, paddingBottom: SPACING.xxl },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: RADII.pill, marginBottom: SPACING.md },
  nativeBg: { borderTopLeftRadius: RADII.xl, borderTopRightRadius: RADII.xl, borderTopWidth: 1 },
  nativeHandle: { width: 40, height: 4 },
  nativeContainer: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.xxl },
  innerWrap: { gap: SPACING.md },
  header: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  headerText: { flex: 1, gap: 2 },
  closeOnlyRow: { alignItems: "flex-end" },
  closeBtn: { width: 44, height: 44, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  errorBanner: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.xs + 2, borderRadius: RADII.md, borderWidth: 1, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  errorText: { flex: 1, fontWeight: "600" },
  loadingRow: { alignItems: "center", paddingVertical: SPACING.xs },
  body: { gap: SPACING.md, paddingBottom: SPACING.md },
});