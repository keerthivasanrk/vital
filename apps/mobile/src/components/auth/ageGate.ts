const DOB_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MINIMUM_ADULT_AGE = 18;

/**
 * Compute exact calendar age in whole years for a YYYY-MM-DD date string.
 * Returns null for malformed, impossible (e.g. non-leap Feb 29), pre-1900, or future dates.
 */
export function calculateExactAge(
  dob: string,
  referenceDate: Date = new Date()
): number | null {
  const match = DOB_PATTERN.exec(dob.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const parsedUtc = new Date(Date.UTC(year, month - 1, day));
  if (
    parsedUtc.getUTCFullYear() !== year ||
    parsedUtc.getUTCMonth() !== month - 1 ||
    parsedUtc.getUTCDate() !== day
  ) {
    return null;
  }

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  if (
    year > refYear ||
    (year === refYear && (month > refMonth || (month === refMonth && day > refDay)))
  ) {
    return null;
  }

  const hadBirthdayThisYear = refMonth > month || (refMonth === month && refDay >= day);
  return refYear - year - (hadBirthdayThisYear ? 0 : 1);
}
