import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Skeleton } from "@/src/components/ui/Skeleton";

export interface SkeletonBoxProps {
  readonly height?: number;
  readonly width?: number | `${number}%`;
  readonly borderRadius?: number;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function SkeletonBox({
  height = 20,
  width = "100%",
  borderRadius,
  testID,
  style,
}: SkeletonBoxProps) {
  return (
    <Skeleton
      height={height}
      width={width}
      borderRadius={borderRadius}
      variant="rect"
      testID={testID}
      style={style}
    />
  );
}
