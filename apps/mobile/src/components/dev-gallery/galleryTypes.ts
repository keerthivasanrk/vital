import type { TextStyle } from "react-native";

export type GalleryStateFilter =
  | "all"
  | "default"
  | "disabled"
  | "loading"
  | "error"
  | "focused";

export type GalleryStateKey = Exclude<GalleryStateFilter, "all">;

export interface GalleryStateOption {
  readonly value: GalleryStateFilter;
  readonly label: string;
}

export const GALLERY_STATE_OPTIONS: readonly GalleryStateOption[] = [
  { value: "all", label: "All" },
  { value: "default", label: "Default" },
  { value: "disabled", label: "Disabled" },
  { value: "loading", label: "Loading" },
  { value: "error", label: "Error" },
  { value: "focused", label: "Focused" },
] as const;

export const GALLERY_STATE_KEYS: readonly GalleryStateKey[] = [
  "default",
  "disabled",
  "loading",
  "error",
  "focused",
] as const;

export interface GallerySectionProps {
  readonly fontScaleMultiplier: 1 | 2;
  readonly activeStateFilter: GalleryStateFilter;
}

export function showsState(
  filter: GalleryStateFilter,
  state: GalleryStateKey
): boolean {
  return filter === "all" || filter === state;
}

export function scaledTypeStyle(
  base: { readonly fontSize: number; readonly lineHeight: number },
  multiplier: 1 | 2
): Pick<TextStyle, "fontSize" | "lineHeight"> {
  return {
    fontSize: Math.round(base.fontSize * multiplier),
    lineHeight: Math.round(base.lineHeight * multiplier),
  };
}
