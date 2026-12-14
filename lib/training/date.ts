/**
 * Pure UTC ISO date (YYYY-MM-DD) arithmetic helpers for /lib/training.
 * Never calls Date.now() or implicit local timezones.
 */

const MS_PER_DAY = 86_400_000;

export function parseIsoDateUtc(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    throw new Error(
      `Invalid ISO date format (expected YYYY-MM-DD): ${isoDate}`,
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${isoDate}`);
  }
  return dt;
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDateUtc(isoDate);
  return formatIsoDateUtc(new Date(dt.getTime() + days * MS_PER_DAY));
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

/** Returns 0 (Sunday) .. 6 (Saturday) in UTC */
export function getDayOfWeekIso(isoDate: string): number {
  return parseIsoDateUtc(isoDate).getUTCDay();
}

/** Returns Monday (YYYY-MM-DD) of the ISO/Strava Monday–Sunday week containing isoDate */
export function getMondayOfWeekIso(isoDate: string): string {
  const dow = getDayOfWeekIso(isoDate);
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysIso(isoDate, offsetToMonday);
}

/**
 * Computes the exact Sunday end date (YYYY-MM-DD) for a Monday–Sunday training
 * block of `blockWeeks` weeks starting on `startIso`.
 */
export function computeTrainingBlockEndDate(
  startIso: string,
  blockWeeks: number,
): string {
  const planMondayStart = getMondayOfWeekIso(startIso);
  const clampedWeeks = Math.min(24, Math.max(4, Math.round(blockWeeks)));
  return addDaysIso(planMondayStart, clampedWeeks * 7 - 1);
}

/** Formats an ISO timestamp string into YYYY-MM-DD in the given IANA timezone. */
export function formatTimestampDateInTimezone(
  timestampIso: string,
  timezone = "Asia/Jakarta",
): string {
  // Normalize Postgres/PostgREST timestamp variants like "2026-12-05 21:51:19+00"
  const normalized = timestampIso
    .trim()
    .replace(" ", "T")
    .replace(/([+-]\d{2})$/, "$1:00");
  const parsedMs = Date.parse(normalized);
  if (!Number.isFinite(parsedMs)) {
    return timestampIso.slice(0, 10);
  }
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(parsedMs));
  } catch {
    return timestampIso.slice(0, 10);
  }
}
