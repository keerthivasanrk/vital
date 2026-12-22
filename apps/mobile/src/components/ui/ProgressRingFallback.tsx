import React from "react";
import Svg, { Circle as SvgCircle } from "react-native-svg";

export interface ProgressRingSegment {
  readonly key: string;
  readonly progress: number;
  readonly colors: readonly [string, string];
  readonly label?: string;
}

export interface RingSegmentMetrics {
  readonly count: number;
  readonly gap: number;
  readonly slotSpan: number;
}

export interface SvgFallbackProps {
  readonly size: number;
  readonly strokeWidth: number;
  readonly clamped: number;
  readonly strokeColor: string;
  readonly trackColor: string;
  readonly segments?: readonly ProgressRingSegment[];
}

export function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

export function buildCircleSvgPath(center: number, radius: number): string {
  return [
    `M ${center} ${center - radius}`,
    `A ${radius} ${radius} 0 1 1 ${center} ${center + radius}`,
    `A ${radius} ${radius} 0 1 1 ${center} ${center - radius}`,
  ].join(" ");
}

export function getRingSegmentMetrics(segmentCount: number): RingSegmentMetrics {
  const count = Math.max(1, segmentCount);
  const gap = count > 1 ? Math.min(0.04, 0.2 / count) : 0;
  return { count, gap, slotSpan: 1 / count - gap };
}

export function getRingSegmentStart(index: number, metrics: RingSegmentMetrics): number {
  return index / metrics.count + metrics.gap / 2;
}

export function SvgRingFallback({
  size,
  strokeWidth,
  clamped,
  strokeColor,
  trackColor,
  segments,
}: SvgFallbackProps) {
  const center = size / 2;
  const radius = Math.max(4, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;

  if (segments && segments.length > 0) {
    const metrics = getRingSegmentMetrics(segments.length);
    const trackArc = circumference * metrics.slotSpan;

    return (
      <Svg width={size} height={size}>
        {segments.map((seg, index) => {
          const slotStart = getRingSegmentStart(index, metrics);
          const rotateDeg = -90 + slotStart * 360;
          const activeArc = trackArc * clampUnit(seg.progress);
          return (
            <React.Fragment key={seg.key}>
              <SvgCircle
                cx={center}
                cy={center}
                r={radius}
                stroke={trackColor}
                strokeWidth={strokeWidth}
                strokeDasharray={`${trackArc} ${circumference}`}
                strokeLinecap="round"
                transform={`rotate(${rotateDeg} ${center} ${center})`}
                fill="none"
              />
              {activeArc > 0.5 ? (
                <SvgCircle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={seg.colors[0]}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${activeArc} ${circumference}`}
                  strokeLinecap="round"
                  transform={`rotate(${rotateDeg} ${center} ${center})`}
                  fill="none"
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size}>
      <SvgCircle
        cx={center}
        cy={center}
        r={radius}
        stroke={trackColor}
        strokeWidth={strokeWidth}
        fill="none"
      />
      <SvgCircle
        cx={center}
        cy={center}
        r={radius}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={circumference * (1 - clamped)}
        strokeLinecap="round"
        transform={`rotate(-90 ${center} ${center})`}
        fill="none"
      />
    </Svg>
  );
}
