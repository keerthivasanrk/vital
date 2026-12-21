const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIMEZONE_SUFFIX_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/i;

export interface LocalFormatOptions {
  readonly timeZone?: string;
  readonly locale?: string;
}

export function parseUtcIso(raw: string | Date): Date {
  if (raw instanceof Date) {
    return new Date(raw.getTime());
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return new Date(Number.NaN);
  }
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return new Date(`${trimmed}T00:00:00Z`);
  }
  const normalized = trimmed.includes(" ") && !trimmed.includes("T")
    ? trimmed.replace(" ", "T")
    : trimmed;
  const isoWithTz = TIMEZONE_SUFFIX_PATTERN.test(normalized)
    ? normalized
    : `${normalized}Z`;
  return new Date(isoWithTz);
}

export function formatLocalTime(
  iso: string | Date,
  options?: LocalFormatOptions
): string {
  const date = parseUtcIso(iso);
  if (Number.isNaN(date.getTime())) {
    return "--";
  }
  return new Intl.DateTimeFormat(options?.locale, {
    hour: "2-digit",
    minute: "2-digit",
    ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
  }).format(date);
}

export function formatLocalDate(
  iso: string | Date,
  options?: LocalFormatOptions
): string {
  const isDateOnlyString = typeof iso === "string" && DATE_ONLY_PATTERN.test(iso.trim());
  const date = parseUtcIso(iso);
  if (Number.isNaN(date.getTime())) {
    return "--";
  }
  const resolvedZone = isDateOnlyString ? "UTC" : options?.timeZone;
  return new Intl.DateTimeFormat(options?.locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(resolvedZone ? { timeZone: resolvedZone } : {}),
  }).format(date);
}
