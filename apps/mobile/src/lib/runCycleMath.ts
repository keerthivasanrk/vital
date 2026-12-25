export interface GeoCoord {
  readonly lat: number;
  readonly lng: number;
}

export interface TrackPoint extends GeoCoord {
  readonly timestampMs?: number;
  readonly elevationM?: number;
}

export interface SplitRecord {
  readonly splitNumber: number;
  readonly distanceKm: number;
  readonly durationSeconds: number;
  readonly paceSecPerKm: number;
  readonly paceLabel: string;
  readonly speedKmh: number;
}

export interface TrackSummary {
  readonly totalDistanceKm: number;
  readonly totalDurationSeconds: number;
  readonly avgPaceSecPerKm: number;
  readonly avgPaceLabel: string;
  readonly avgSpeedKmh: number;
  readonly splits: readonly SplitRecord[];
}

export type CardioModality = "running" | "cycling" | "walking";
export type PaceEffortZone = "easy" | "steady" | "brisk" | "tempo";

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;

function isValidCoord(pt: GeoCoord): boolean {
  return (
    Number.isFinite(pt.lat) &&
    Number.isFinite(pt.lng) &&
    pt.lat >= -90 &&
    pt.lat <= 90 &&
    pt.lng >= -180 &&
    pt.lng <= 180
  );
}

export function haversineKm(a: GeoCoord, b: GeoCoord): number {
  if (!isValidCoord(a) || !isValidCoord(b)) return 0;
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const clamped = Math.min(1, Math.max(0, h));
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clamped));
}

export function computePaceSecPerKm(distanceKm: number, durationSeconds: number): number {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(durationSeconds)) return 0;
  if (distanceKm <= 0 || durationSeconds <= 0) return 0;
  return Math.round((durationSeconds / distanceKm) * 10) / 10;
}

export function computeSpeedKmh(distanceKm: number, durationSeconds: number): number {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(durationSeconds)) return 0;
  if (distanceKm <= 0 || durationSeconds <= 0) return 0;
  return Math.round((distanceKm / (durationSeconds / 3600)) * 100) / 100;
}

export function formatPaceMinPerKm(paceSecPerKm: number): string {
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) return "--:-- /km";
  const rounded = Math.round(paceSecPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} /km`;
}

function buildSplitRecord(splitNumber: number, distanceKm: number, durationSeconds: number): SplitRecord {
  const safeDist = Math.round(distanceKm * 1000) / 1000;
  const safeDur = Math.round(durationSeconds * 10) / 10;
  const paceSecPerKm = computePaceSecPerKm(safeDist, safeDur);
  return {
    splitNumber,
    distanceKm: safeDist,
    durationSeconds: safeDur,
    paceSecPerKm,
    paceLabel: formatPaceMinPerKm(paceSecPerKm),
    speedKmh: computeSpeedKmh(safeDist, safeDur),
  };
}

export function computeSplitsFromTrackPoints(
  points: readonly TrackPoint[],
  splitDistanceKm = 1
): TrackSummary {
  const targetKm = Number.isFinite(splitDistanceKm) && splitDistanceKm > 0 ? splitDistanceKm : 1;
  if (points.length < 2) {
    return { totalDistanceKm: 0, totalDurationSeconds: 0, avgPaceSecPerKm: 0, avgPaceLabel: "--:-- /km", avgSpeedKmh: 0, splits: [] };
  }

  let totalKm = 0;
  let totalSec = 0;
  let bucketKm = 0;
  let bucketSec = 0;
  const splits: SplitRecord[] = [];

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    let segKm = haversineKm(prev, curr);
    const hasTimes =
      typeof prev.timestampMs === "number" &&
      typeof curr.timestampMs === "number" &&
      curr.timestampMs >= prev.timestampMs;
    let segSec = hasTimes ? ((curr.timestampMs ?? 0) - (prev.timestampMs ?? 0)) / 1000 : 0;

    totalKm += segKm;
    totalSec += segSec;

    while (segKm > 1e-6 && bucketKm + segKm >= targetKm) {
      const neededKm = targetKm - bucketKm;
      const ratio = segKm > 0 ? neededKm / segKm : 0;
      const usedSec = segSec * ratio;
      splits.push(buildSplitRecord(splits.length + 1, targetKm, bucketSec + usedSec));
      segKm -= neededKm;
      segSec -= usedSec;
      bucketKm = 0;
      bucketSec = 0;
    }

    bucketKm += segKm;
    bucketSec += segSec;
  }

  if (bucketKm >= 0.05) {
    splits.push(buildSplitRecord(splits.length + 1, bucketKm, bucketSec));
  }

  const roundedDist = Math.round(totalKm * 1000) / 1000;
  const roundedSec = Math.round(totalSec * 10) / 10;
  const avgPace = computePaceSecPerKm(roundedDist, roundedSec);
  return {
    totalDistanceKm: roundedDist,
    totalDurationSeconds: roundedSec,
    avgPaceSecPerKm: avgPace,
    avgPaceLabel: formatPaceMinPerKm(avgPace),
    avgSpeedKmh: computeSpeedKmh(roundedDist, roundedSec),
    splits,
  };
}

export function classifyPaceEffortZone(params: {
  readonly activityType: CardioModality;
  readonly speedKmh: number;
  readonly paceSecPerKm: number;
}): { readonly zone: PaceEffortZone; readonly label: string; readonly rationale: string } {
  const { activityType, speedKmh, paceSecPerKm } = params;
  if (activityType === "cycling") {
    if (speedKmh < 16) return { zone: "easy", label: "Easy Spin", rationale: "Below 16 km/h recovery cadence" };
    if (speedKmh <= 24) return { zone: "steady", label: "Steady Aerobic", rationale: "16–24 km/h aerobic pace" };
    return { zone: "tempo", label: "Tempo Ride", rationale: "Above 24 km/h sustained effort" };
  }
  if (activityType === "walking") {
    if (speedKmh < 4.5) return { zone: "easy", label: "Easy Walk", rationale: "Below 4.5 km/h relaxed stride" };
    if (speedKmh <= 6.0) return { zone: "brisk", label: "Brisk Walk", rationale: "4.5–6.0 km/h WHO moderate zone" };
    return { zone: "tempo", label: "Power Walk", rationale: "Above 6.0 km/h brisk tempo" };
  }
  if (paceSecPerKm <= 0 || paceSecPerKm >= 420) {
    return { zone: "easy", label: "Easy Conversational", rationale: "7:00+ /km aerobic base" };
  }
  if (paceSecPerKm >= 330) {
    return { zone: "steady", label: "Steady Aerobic", rationale: "5:30–7:00 /km aerobic endurance" };
  }
  return { zone: "tempo", label: "Tempo Pace", rationale: "Faster than 5:30 /km threshold work" };
}
