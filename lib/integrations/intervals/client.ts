import { z } from "zod";
import {
  extractActivityTelemetrySplits,
  extractKmSplitsFromStreams,
  type ActivityLapSplit,
  type ActivityTelemetrySummary,
  type TelemetrySplitSample,
} from "@/lib/training/match";
import type { MorningWellnessSnapshot, SessionStep } from "@/types/training";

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

export function isIntervalsStrengthOrMobilityType(
  type?: string | null,
): boolean {
  if (!type) return false;
  const normalized = type.trim().toLowerCase();
  return (
    normalized.includes("strength") ||
    normalized.includes("weight") ||
    normalized.includes("yoga") ||
    normalized.includes("pilates") ||
    normalized.includes("mobility") ||
    normalized.includes("flexibility") ||
    normalized === "workout"
  );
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

export interface IntervalsFetchStats {
  activities: IntervalsActivity[];
  rawCount: number;
  stravaRestrictedCount: number;
}

function isStravaRestrictedStub(item: unknown): boolean {
  if (!item || typeof item !== "object") return false;
  const record = item as Record<string, unknown>;
  const note =
    typeof record._note === "string" ? record._note.toLowerCase() : "";
  const source =
    typeof record.source === "string" ? record.source.toUpperCase() : "";
  const hasDistance = typeof record.distance === "number";
  return (note.includes("strava") || source === "STRAVA") && !hasDistance;
}

export async function fetchIntervalsActivitiesDetailed(options: {
  apiKey: string;
  athleteId: string;
  oldestIso: string;
  newestIso: string;
}): Promise<IntervalsFetchStats> {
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
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    },
  );

  if (!res.ok) {
    throw new Error(
      `Gagal mengambil aktivitas Intervals.icu (status ${res.status}).`,
    );
  }

  const json: unknown = await res.json();
  if (!Array.isArray(json)) {
    throw new Error("Format daftar aktivitas Intervals.icu tidak valid.");
  }

  // Parse item-by-item so one Strava-restricted stub or non-run note never aborts all runs
  const validActivities: IntervalsActivity[] = [];
  let stravaRestrictedCount = 0;

  for (const item of json) {
    if (isStravaRestrictedStub(item)) {
      stravaRestrictedCount += 1;
      continue;
    }
    const parsed = intervalsActivitySchema.safeParse(item);
    if (parsed.success) {
      validActivities.push(parsed.data);
    }
  }

  return {
    activities: validActivities,
    rawCount: json.length,
    stravaRestrictedCount,
  };
}

export async function fetchIntervalsActivities(options: {
  apiKey: string;
  athleteId: string;
  oldestIso: string;
  newestIso: string;
}): Promise<IntervalsActivity[]> {
  const result = await fetchIntervalsActivitiesDetailed(options);
  return result.activities;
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

const intervalsStreamSchema = z.object({
  type: z.string(),
  data: z.array(z.number().nullable()).nullable().optional(),
});

const intervalsLapSchema = z.object({
  type: z.string().nullable().optional(),
  distance: z.number().nullable().optional(),
  moving_time: z.number().nullable().optional(),
  elapsed_time: z.number().nullable().optional(),
  average_heartrate: z.number().nullable().optional(),
  max_heartrate: z.number().nullable().optional(),
  average_cadence: z.number().nullable().optional(),
  average_stride: z.number().nullable().optional(),
  total_elevation_gain: z.number().nullable().optional(),
});

const intervalsActivityDetailSchema = z.object({
  average_cadence: z.number().nullable().optional(),
  max_heartrate: z.number().nullable().optional(),
  average_stride: z.number().nullable().optional(),
  calories: z.number().nullable().optional(),
  icu_hr_zone_times: z.array(z.number().nullable()).nullable().optional(),
  icu_intervals: z.array(intervalsLapSchema).nullable().optional(),
});

function normalizeCadenceSpm(rawCadence?: number | null): number | null {
  if (typeof rawCadence !== "number" || !Number.isFinite(rawCadence)) {
    return null;
  }
  if (rawCadence <= 0) return null;
  return Math.round(rawCadence < 130 ? rawCadence * 2 : rawCadence);
}

/**
 * Fetches activity lap intervals + time-series distance/time/hr/cadence/altitude
 * streams for an Intervals.icu activity and converts them into Cadenza's
 * non-GPS ActivityTelemetrySummary (laps, km splits, cadence, HR, best efforts).
 */
export async function fetchIntervalsActivityTelemetry(options: {
  apiKey: string;
  activityId: string;
}): Promise<ActivityTelemetrySummary | null> {
  const cleanId = options.activityId.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cleanId)) {
    return null;
  }

  const headers = {
    Authorization: buildBasicAuthHeader(options.apiKey),
    Accept: "application/json",
  };

  const [streamsRes, detailRes] = await Promise.allSettled([
    fetch(
      `${INTERVALS_BASE_URL}/activity/${encodeURIComponent(cleanId)}/streams.json?types=time,distance,heartrate,cadence,altitude`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      },
    ),
    fetch(
      `${INTERVALS_BASE_URL}/activity/${encodeURIComponent(cleanId)}?intervals=true`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      },
    ),
  ]);

  let summary: ActivityTelemetrySummary | null = null;
  let kmSplits: ActivityTelemetrySummary["kmSplits"] = [];

  if (streamsRes.status === "fulfilled" && streamsRes.value.ok) {
    const raw: unknown = await streamsRes.value.json().catch(() => null);
    const parsed = z.array(intervalsStreamSchema).safeParse(raw);
    if (parsed.success) {
      const timeStream =
        parsed.data.find((s) => s.type === "time")?.data ?? null;
      const distStream =
        parsed.data.find((s) => s.type === "distance")?.data ?? null;
      const hrStream =
        parsed.data.find((s) => s.type === "heartrate")?.data ?? null;
      const cadenceStream =
        parsed.data.find((s) => s.type === "cadence")?.data ?? null;
      const altitudeStream =
        parsed.data.find((s) => s.type === "altitude")?.data ?? null;

      if (timeStream && distStream) {
        const count = Math.min(timeStream.length, distStream.length);
        if (count >= 10) {
          const samples: TelemetrySplitSample[] = [];
          let prevTime: number | null = null;
          let prevDist: number | null = null;

          for (let i = 0; i < count; i++) {
            const t = timeStream[i];
            const d = distStream[i];
            if (
              typeof t !== "number" ||
              !Number.isFinite(t) ||
              typeof d !== "number" ||
              !Number.isFinite(d)
            ) {
              continue;
            }

            const hrVal = hrStream?.[i];
            const hr =
              typeof hrVal === "number" && Number.isFinite(hrVal) && hrVal >= 30
                ? hrVal
                : undefined;

            if (prevTime === null || prevDist === null) {
              samples.push({ elapsedSec: t, speedMps: 0, hr });
              prevTime = t;
              prevDist = d;
              continue;
            }

            const dt = t - prevTime;
            const dd = Math.max(0, d - prevDist);
            if (dt > 0 && dt <= 300) {
              samples.push({
                elapsedSec: t,
                speedMps: dd / dt,
                hr,
              });
            } else if (dt > 300) {
              samples.push({ elapsedSec: t, speedMps: 0, hr });
            }
            prevTime = t;
            prevDist = d;
          }

          summary = extractActivityTelemetrySplits(samples);
          kmSplits = extractKmSplitsFromStreams({
            timeStream,
            distStream,
            hrStream,
            cadenceStream,
            altitudeStream,
          });
        }
      }
    }
  }

  let laps: ActivityLapSplit[] = [];
  let avgCadenceSpm: number | null = null;
  let maxHr: number | null = null;
  let avgStrideM: number | null = null;
  let calories: number | null = null;
  let hrZoneTimesSec: number[] | null = null;

  if (detailRes.status === "fulfilled" && detailRes.value.ok) {
    const rawDetail: unknown = await detailRes.value.json().catch(() => null);
    const parsedDetail = intervalsActivityDetailSchema.safeParse(rawDetail);
    if (parsedDetail.success) {
      const d = parsedDetail.data;
      avgCadenceSpm = normalizeCadenceSpm(d.average_cadence);
      maxHr =
        typeof d.max_heartrate === "number" && d.max_heartrate >= 30
          ? Math.round(d.max_heartrate)
          : null;
      avgStrideM =
        typeof d.average_stride === "number" && d.average_stride > 0
          ? Math.round(d.average_stride * 100) / 100
          : null;
      calories =
        typeof d.calories === "number" && d.calories > 0
          ? Math.round(d.calories)
          : null;
      if (Array.isArray(d.icu_hr_zone_times)) {
        hrZoneTimesSec = d.icu_hr_zone_times
          .slice(0, 5)
          .map((v) => (typeof v === "number" && v >= 0 ? Math.round(v) : 0));
      }

      if (Array.isArray(d.icu_intervals)) {
        laps = d.icu_intervals
          .map((iv, idx) => {
            const distM = Math.round(iv.distance ?? 0);
            const durS = Math.round(iv.moving_time ?? iv.elapsed_time ?? 0);
            if (distM < 20 || durS <= 0) return null;
            return {
              lapNumber: idx + 1,
              type:
                (iv.type ?? "").toUpperCase() === "RECOVERY"
                  ? ("recovery" as const)
                  : ("work" as const),
              distanceM: distM,
              durationS: durS,
              paceSecPerKm: Math.round(durS / (distM / 1000)),
              avgHr:
                typeof iv.average_heartrate === "number" &&
                iv.average_heartrate >= 30
                  ? Math.round(iv.average_heartrate)
                  : null,
              maxHr:
                typeof iv.max_heartrate === "number" && iv.max_heartrate >= 30
                  ? Math.round(iv.max_heartrate)
                  : null,
              avgCadenceSpm: normalizeCadenceSpm(iv.average_cadence),
              avgStrideM:
                typeof iv.average_stride === "number" && iv.average_stride > 0
                  ? Math.round(iv.average_stride * 100) / 100
                  : null,
              elevGainM:
                typeof iv.total_elevation_gain === "number"
                  ? Math.round(iv.total_elevation_gain)
                  : null,
            } satisfies ActivityLapSplit;
          })
          .filter((item): item is ActivityLapSplit => item !== null)
          .map((item, idx) => ({ ...item, lapNumber: idx + 1 }));
      }
    }
  }

  if (!summary && laps.length === 0 && kmSplits.length === 0) {
    return null;
  }

  return {
    firstHalfPaceSecPerKm: summary?.firstHalfPaceSecPerKm ?? null,
    secondHalfPaceSecPerKm: summary?.secondHalfPaceSecPerKm ?? null,
    fiveKmSplits: summary?.fiveKmSplits ?? [],
    bestEfforts: summary?.bestEfforts ?? {},
    hasImpossiblePaceSpike: summary?.hasImpossiblePaceSpike ?? false,
    avgCadenceSpm,
    maxHr,
    avgStrideM,
    calories,
    hrZoneTimesSec,
    laps,
    kmSplits,
  };
}

const intervalsWellnessEntrySchema = z.object({
  id: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  restingHR: z.number().nullable().optional(),
  hrv: z.number().nullable().optional(),
  sleepSecs: z.number().nullable().optional(),
});

export type IntervalsWellnessEntry = z.infer<
  typeof intervalsWellnessEntrySchema
>;

/**
 * Pure summarizer converting Intervals.icu /wellness daily rows into
 * latest morning metrics + 14-day baselines for adaptation safety checks.
 */
export function summarizeIntervalsWellness(
  entries: ReadonlyArray<IntervalsWellnessEntry>,
): MorningWellnessSnapshot | null {
  const sorted = [...entries]
    .filter(
      (e) =>
        (typeof e.restingHR === "number" &&
          e.restingHR >= 30 &&
          e.restingHR <= 140) ||
        (typeof e.hrv === "number" && e.hrv >= 5 && e.hrv <= 300) ||
        (typeof e.sleepSecs === "number" && e.sleepSecs > 0),
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  if (sorted.length === 0) return null;

  const latest = sorted[sorted.length - 1]!;
  const prior = sorted.slice(Math.max(0, sorted.length - 15), -1);

  const priorRhrs = prior
    .map((e) => e.restingHR)
    .filter((v): v is number => typeof v === "number" && v >= 30 && v <= 140);
  const priorHrvs = prior
    .map((e) => e.hrv)
    .filter((v): v is number => typeof v === "number" && v >= 5 && v <= 300);

  const avgRhr =
    priorRhrs.length > 0
      ? Math.round(priorRhrs.reduce((a, b) => a + b, 0) / priorRhrs.length)
      : null;
  const avgHrv =
    priorHrvs.length > 0
      ? Math.round(
          (priorHrvs.reduce((a, b) => a + b, 0) / priorHrvs.length) * 100,
        ) / 100
      : null;

  return {
    wellnessDate: latest.id,
    restingHrLatest:
      typeof latest.restingHR === "number" &&
      latest.restingHR >= 30 &&
      latest.restingHR <= 140
        ? Math.round(latest.restingHR)
        : null,
    restingHrBaseline: avgRhr,
    hrvRmssd:
      typeof latest.hrv === "number" && latest.hrv >= 5 && latest.hrv <= 300
        ? Math.round(latest.hrv * 100) / 100
        : null,
    hrvBaseline: avgHrv,
    sleepSecs:
      typeof latest.sleepSecs === "number" &&
      latest.sleepSecs > 0 &&
      latest.sleepSecs <= 86_400
        ? Math.round(latest.sleepSecs)
        : null,
  };
}

/**
 * Fetches morning wellness entries (restingHR, hrv, sleepSecs) from Intervals.icu
 * for the requested YYYY-MM-DD range. Non-fatal if user's watch doesn't upload wellness.
 */
export async function fetchIntervalsWellness(options: {
  apiKey: string;
  athleteId: string;
  oldestIso: string;
  newestIso: string;
}): Promise<MorningWellnessSnapshot | null> {
  const id = sanitizeAthleteId(options.athleteId);
  const params = new URLSearchParams({
    oldest: options.oldestIso.slice(0, 10),
    newest: options.newestIso.slice(0, 10),
  });

  const res = await fetch(
    `${INTERVALS_BASE_URL}/athlete/${id}/wellness?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Authorization: buildBasicAuthHeader(options.apiKey),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    },
  );

  if (!res.ok) return null;
  const json: unknown = await res.json().catch(() => null);
  if (!Array.isArray(json)) return null;

  const valid: IntervalsWellnessEntry[] = [];
  for (const row of json) {
    const parsed = intervalsWellnessEntrySchema.safeParse(row);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return summarizeIntervalsWellness(valid);
}
