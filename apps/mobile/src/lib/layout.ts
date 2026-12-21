import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const TAB_BAR_BASE_HEIGHT = 64;
export const VITA_ORB_CLEARANCE = 24;

export function computeTabContentPadding(bottomInset: number): number {
  const safeBottom = Math.max(bottomInset, Platform.OS === "ios" ? 16 : 10);
  return safeBottom + TAB_BAR_BASE_HEIGHT + VITA_ORB_CLEARANCE;
}

export function useTabContentPadding(): number {
  const insets = useSafeAreaInsets();
  return computeTabContentPadding(insets.bottom);
}
