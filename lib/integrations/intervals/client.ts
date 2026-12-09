import { z } from "zod";
import type { SessionStep } from "@/types/training";

const INTERVALS_BASE_URL = "https://intervals.icu/api/v1";

const intervalsSportSettingsSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String).optional(),
  types: z.array(z.string()).nullable().optional(),
  max_hr: z.number().nullable().optional(),
  lthr: z.number().nullable().optional(),
  hr_zones: z.array(z.number()).nullable().optional(),
  hr_zone_names: z.array(z.string()).nullable().optional(),
});

const intervalsAthleteSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  name: z.string().nullable().optional(),
  icu_resting_hr: z.number().nullable().optional(),
  sportSettings: z.array(intervalsSportSettingsSchema).nullable().optional(),
});

export interface IntervalsRunHrSettings {
  maxHr: number | null;
  lthr: number | null;
  restingHr: number | null;
  hrZones: number[] | null;
  hrZoneNames: string[] | null;
}

const intervalsActivitySchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  type: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  start_date_local: z.string(),
  distance: z.number().nullable().optional(),
  moving_time: z.number().nullable().optional(),
  elapsed_time: z.number().nullable().optional(),
  average_heartrate: z.number().nullable().optional(),
  total_elevation_gain: z.number().nullable().optional(),
  icu_training_load: z.number().nullable().optional(),
  decoupling: z.number().nullable().optional(),
});

const intervalsEventResponseSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  name: z.string().nullable().optional(),
  start_date_local: z.string().optional(),
});

export type IntervalsAthlete = z.infer<typeof intervalsAthleteSchema>;
export type IntervalsActivity = z.infer<typeof intervalsActivitySchema>;

const EXCLUDED_NON_RUN = new Set([
  "ride",
  "virtualride",
  "ebikeride",
  "swim",
  "walk",
  "hike",
  "weighttraining",
  "workout",
  "yoga",
]);

export function isIntervalsRunType(type?: string | null): boolean {
  if (!type) return false;
  const normalized = type.trim().toLowerCase();
  if (EXCLUDED_NON_RUN.has(normalized)) return false;
  return normalized.includes("run") || normalized === "treadmill";
}

function buildBasicAuthHeader(apiKey: string): string {
  const raw = `API_KEY:${apiKey.trim()}`;
  return `Basic ${Buffer.from(raw, "utf8").toString("base64")}`;
}

function sanitizeAthleteId(athleteId?: string | null): string {
  const trimmed = (athleteId ?? "").trim();
  if (!trimmed) return "0";
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(trimmed)) {
    throw new Error("Format Athlete ID Intervals.icu tidak valid.");
  }
  return trimmed;
}

export async function fetchIntervalsAthlete(options: {
  apiKey: string;
  athleteId?: string | null;
}): Promise<IntervalsAthlete> {
  const id = sanitizeAthleteId(options.athleteId);
  const res = await fetch(`${INTERVALS_BASE_URL}/athlete/${id}`, {
    method: "GET",
    headers: {
      Authorization: buildBasicAuthHeader(options.apiKey),
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      "API Key atau Athlete ID Intervals.icu tidak valid atau ditolak.",
    );
  }
  if (!res.ok) {
    throw new Error(`Intervals.icu mengembalikan status ${res.status}.`);
  }

  const json: unknown = await res.json();
  const parsed = intervalsAthleteSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Respons profil Intervals.icu tidak sesuai format.");
  }
  return parsed.data;
}

/**
 * Fetches the athlete's Run sport settings (max_hr, lthr, hr_zones) and resting HR
 * from Intervals.icu so Cadenza matches the exact HR zones configured on their smartwatch.
 */
export async function fetchIntervalsRunHrSettings(options: {
  apiKey: string;
  athleteId?: string | null;
}): Promise<IntervalsRunHrSettings> {
  const id = sanitizeAthleteId(options.athleteId);
  const headers = {
    Authorization: buildBasicAuthHeader(options.apiKey),
    Accept: "application/json",
  };

  const [sportRes, athleteRes] = await Promise.allSettled([
    fetch(`${INTERVALS_BASE_URL}/athlete/${id}/sport-settings/Run`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    }),
    fetch(`${INTERVALS_BASE_URL}/athlete/${id}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    }),
  ]);

  let sportData: z.infer<typeof intervalsSportSettingsSchema> | null = null;
  if (sportRes.status === "fulfilled" && sportRes.value.ok) {
    const raw: unknown = await sportRes.value.json().catch(() => null);
    const parsed = intervalsSportSettingsSchema.safeParse(raw);
    if (parsed.success) {
      sportData = parsed.data;
    }
  }

  let athleteData: IntervalsAthlete | null = null;
  if (athleteRes.status === "fulfilled" && athleteRes.value.ok) {
    const raw: unknown = await athleteRes.value.json().catch(() => null);
    const parsed = intervalsAthleteSchema.safeParse(raw);
    if (parsed.success) {
      athleteData = parsed.data;
    }
  }

  if (!sportData && athleteData?.sportSettings?.length) {
    sportData =
      athleteData.sportSettings.find((s) =>
        s.types?.some((t) => t.toLowerCase() === "run"),
      ) ??
      athleteData.sportSettings[0] ??
      null;
  }

  return {
    maxHr:
      typeof sportData?.max_hr === "number"
        ? Math.round(sportData.max_hr)
        : null,
    lthr:
      typeof sportData?.lthr === "number" ? Math.round(sportData.lthr) : null,
    restingHr:
      typeof athleteData?.icu_resting_hr === "number"
        ? Math.round(athleteData.icu_resting_hr)
        : null,
    hrZones: sportData?.hr_zones?.length ? sportData.hr_zones : null,
    hrZoneNames: sportData?.hr_zone_names?.length
      ? sportData.hr_zone_names
      : null,
  };
}

export async function fetchIntervalsActivities(options: {
  apiKey: string;
  athleteId: string;
  oldestIso: string;
  newestIso: string;
}): Promise<IntervalsActivity[]> {
  const id = sanitizeAthleteId(options.athleteId);
  const params = new URLSearchParams({
    oldest: options.oldestIso.slice(0, 10),
    newest: options.newestIso.slice(0, 10),
  });

  const res = await fetch(
    `${INTERVALS_BASE_URL}/athlete/${id}/activities?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Authorization: buildBasicAuthHeader(options.apiKey),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    },
  );

  if (!res.ok) {
    throw new Error(
      `Gagal mengambil aktivitas Intervals.icu (status ${res.status}).`,
    );
  }

  const json: unknown = await res.json();
  const parsed = z.array(intervalsActivitySchema).safeParse(json);
  if (!parsed.success) {
    throw new Error("Format daftar aktivitas Intervals.icu tidak valid.");
  }
  return parsed.data;
}

function formatPaceMmSs(secPerKm: number): string {
  const rounded = Math.max(120, Math.round(secPerKm));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatStepDurationOrDistance(step: SessionStep): string {
  if (step.distanceM && step.distanceM > 0) {
    if (step.distanceM >= 1000 && step.distanceM % 1000 === 0) {
      return `${step.distanceM / 1000}km`;
    }
    return `${Math.round(step.distanceM)}m`;
  }
  if (step.durationSec && step.durationSec > 0) {
    if (step.durationSec >= 60 && step.durationSec % 60 === 0) {
      return `${step.durationSec / 60}m`;
    }
    return `${Math.round(step.durationSec)}s`;
  }
  return "10m";
}

function formatStepTarget(
  step: SessionStep,
  fallbackLow?: number | null,
  fallbackHigh?: number | null,
): string {
  const low = step.targetPaceLowS ?? fallbackLow;
  const high = step.targetPaceHighS ?? fallbackHigh;
  if (low && high && low > 0 && high > 0) {
    const fast = Math.min(low, high);
    const slow = Math.max(low, high);
    if (Math.abs(slow - fast) < 3) {
      return `${formatPaceMmSs(fast)}/km Pace`;
    }
    return `${formatPaceMmSs(fast)}-${formatPaceMmSs(slow)}/km Pace`;
  }
  if (step.targetRpe) {
    return `${Math.min(100, Math.max(50, step.targetRpe * 10))}% Pace`;
  }
  return "70% Pace";
}

/**
 * Formats Cadenza planned session steps into Intervals.icu structured workout syntax
 * so Garmin, COROS, and Suunto watches receive structured pace targets natively.
 */
export function formatSessionToIntervalsWorkoutText(session: {
  title: string;
  purpose?: string | null;
  plannedDistanceM?: number | null;
  plannedDurationS?: number | null;
  targetPaceLowS?: number | null;
  targetPaceHighS?: number | null;
  structure: SessionStep[];
}): string {
  const lines: string[] = [];

  if (session.purpose) {
    lines.push(session.purpose.trim(), "");
  }

  if (session.structure.length === 0) {
    const synthetic: SessionStep = {
      label: session.title,
      distanceM: session.plannedDistanceM ?? undefined,
      durationSec: session.plannedDurationS ?? 1800,
      zone: "easy",
      targetPaceLowS: session.targetPaceLowS ?? undefined,
      targetPaceHighS: session.targetPaceHighS ?? undefined,
    };
    lines.push(
      `- ${formatStepDurationOrDistance(synthetic)} ${formatStepTarget(synthetic)}`,
    );
    return lines.join("\n").trim();
  }

  for (const step of session.structure) {
    if (step.zone === "strength" || step.zone === "mobility") {
      lines.push(`- ${step.label}`);
      continue;
    }
    const dur = formatStepDurationOrDistance(step);
    const target = formatStepTarget(
      step,
      session.targetPaceLowS,
      session.targetPaceHighS,
    );

    if (step.repeats && step.repeats > 1) {
      lines.push(`${step.repeats}x`);
      lines.push(`- ${step.label} ${dur} ${target}`);
      if (step.recoverySec && step.recoverySec > 0) {
        const recDur =
          step.recoverySec >= 60 && step.recoverySec % 60 === 0
            ? `${step.recoverySec / 60}m`
            : `${step.recoverySec}s`;
        lines.push(`- Pemulihan ${recDur} 65% Pace`);
      }
      lines.push("");
    } else {
      lines.push(`- ${step.label} ${dur} ${target}`);
    }
  }

  return lines.join("\n").trim();
}

export async function pushIntervalsWorkoutEvent(options: {
  apiKey: string;
  athleteId: string;
  dateIso: string;
  name: string;
  description: string;
}): Promise<{ id: string }> {
  const id = sanitizeAthleteId(options.athleteId);
  const res = await fetch(`${INTERVALS_BASE_URL}/athlete/${id}/events`, {
    method: "POST",
    headers: {
      Authorization: buildBasicAuthHeader(options.apiKey),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      category: "WORKOUT",
      type: "Run",
      start_date_local: `${options.dateIso.slice(0, 10)}T06:00:00`,
      name: options.name,
      description: options.description,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(
      `Gagal mengirim workout ke Intervals.icu (status ${res.status}).`,
    );
  }

  const json: unknown = await res.json();
  const parsed = intervalsEventResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Respons penjadwalan Intervals.icu tidak sesuai format.");
  }
  return { id: parsed.data.id };
}
