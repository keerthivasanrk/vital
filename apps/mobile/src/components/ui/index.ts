import type { ComponentProps } from "react";
import type { AchievementCard } from "./AchievementCard";
import type { NutrientBar } from "./NutrientBar";
import type { SettingsRow } from "./SettingsRow";
import type { VitalBottomSheet } from "./VitalBottomSheet";
import type { VitalButton } from "./VitalButton";
import type { VitalInput } from "./VitalInput";

export {
  AuraButtonBase,
  GhostButton,
  IconButton,
  PrimaryButton,
  SecondaryButton,
} from "./Button";
export type {
  AuraButtonBaseProps,
  AuraButtonProps,
  AuraButtonVariant,
  IconButtonProps,
} from "./Button";

export { VitalButton } from "./VitalButton";
export type VitalButtonProps = ComponentProps<typeof VitalButton>;

export { Chip } from "./Chip";
export type { ChipProps } from "./Chip";

export { SegmentedControl } from "./SegmentedControl";
export type { SegmentedControlProps, SegmentedOption } from "./SegmentedControl";

export { Toggle } from "./Toggle";
export type { ToggleProps } from "./Toggle";

export { getSwitchColors, SettingsRow } from "./SettingsRow";
export type { SwitchColors } from "./SettingsRow";
export type SettingsRowProps = ComponentProps<typeof SettingsRow>;

export { Slider } from "./Slider";
export type { SliderProps } from "./Slider";

export { Stepper } from "./Stepper";
export type { StepperProps } from "./Stepper";

export { SearchBar } from "./SearchBar";
export type { SearchBarProps } from "./SearchBar";

export { VitalInput } from "./VitalInput";
export type VitalInputProps = ComponentProps<typeof VitalInput>;

export { Card } from "./Card";
export type { CardProps, CardVariant } from "./Card";

export { VitalSurface } from "./VitalSurface";
export type { VitalSurfaceProps } from "./VitalSurface";

export { ProgressRing } from "./ProgressRing";
export type { ProgressRingProps, ProgressRingSegment } from "./ProgressRing";

export {
  buildCircleSvgPath,
  clampUnit,
  getRingSegmentMetrics,
  getRingSegmentStart,
  SvgRingFallback,
} from "./ProgressRingFallback";
export type { RingSegmentMetrics, SvgFallbackProps } from "./ProgressRingFallback";

export { NumberTicker } from "./NumberTicker";
export type { NumberTickerProps } from "./NumberTicker";

export { NutrientBar } from "./NutrientBar";
export type NutrientBarProps = ComponentProps<typeof NutrientBar>;

export { MacroTriple } from "./MacroTriple";
export type { MacroTripleProps } from "./MacroTriple";

export { StatTile } from "./StatTile";
export type { StatTileProps } from "./StatTile";

export { TimelineItem } from "./TimelineItem";
export type {
  TimelineItemBucket,
  TimelineItemProps,
  TimelineItemStatus,
} from "./TimelineItem";

export { ListRow } from "./ListRow";
export type { ListRowProps } from "./ListRow";

export { Avatar } from "./Avatar";
export type { AvatarProps } from "./Avatar";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeTone } from "./Badge";

export { DemoBadge } from "./DemoBadge";
export type { DemoBadgeProps } from "./DemoBadge";

export { AchievementCard } from "./AchievementCard";
export type AchievementCardProps = ComponentProps<typeof AchievementCard>;

export {
  ToastBanner,
  ToastProvider,
  useOptionalToast,
  useToast,
} from "./Toast";
export type { ToastBannerProps, ToastPayload, ToastTone } from "./Toast";

export { Banner } from "./Banner";
export type { BannerProps, BannerTone } from "./Banner";

export { ErrorBanner } from "./ErrorBanner";
export type { ErrorBannerProps } from "./ErrorBanner";

export { BottomSheet } from "./BottomSheet";
export type { BottomSheetProps } from "./BottomSheet";

export { VitalBottomSheet } from "./VitalBottomSheet";
export type VitalBottomSheetProps = ComponentProps<typeof VitalBottomSheet>;

export { Modal, VitalModal } from "./Modal";
export type { VitalModalProps } from "./Modal";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

export { AuraIllustration } from "./Illustrations";
export type { IllustrationKind, IllustrationProps } from "./Illustrations";

export { Skeleton, SkeletonGroup } from "./Skeleton";
export type {
  SkeletonGroupProps,
  SkeletonProps,
  SkeletonVariant,
} from "./Skeleton";

export { SkeletonBox } from "./SkeletonBox";
export type { SkeletonBoxProps } from "./SkeletonBox";

export { MediaTile } from "./MediaTile";
export type { MediaTileProps } from "./MediaTile";

export { ChatBubble } from "./ChatBubble";
export type { ChatBubbleProps, ChatRole } from "./ChatBubble";

export { ActionCard } from "./ActionCard";
export type { ActionCardProps } from "./ActionCard";

export { PriceCard } from "./PriceCard";
export type { PriceCardProps } from "./PriceCard";

export {
  TAB_BAR_BASE_HEIGHT,
  useTabContentPadding,
  VitalNavBar,
  VitalNavBar as FloatingTabBar,
} from "./VitalNavBar";
export type { VitalNavBarProps } from "./VitalNavBar";

export {
  COLLAPSING_COMPACT_HEIGHT,
  COLLAPSING_EXPANDED_DELTA,
  CollapsingHeader,
  useCollapsingHeaderScroll,
} from "./CollapsingHeader";
export type { CollapsingHeaderProps } from "./CollapsingHeader";

export { VitaQuickActionsSheet } from "./VitaQuickActionsSheet";
export type { VitaQuickActionsSheetProps } from "./VitaQuickActionsSheet";

export { VitaOrb } from "./VitaOrb";
export type { VitaOrbProps, VitaOrbState } from "./VitaOrb";
