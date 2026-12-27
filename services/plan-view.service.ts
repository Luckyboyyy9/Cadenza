import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/lib/db/database.types";
import {
  addDaysIso,
  classifyRunnerLevel,
  deriveTrainingZonesFromVdot,
  getDayOfWeekIso,
  parseCustomHeartRateZones,
  predictRaceTimeRange,
  resolveTrainingZones,
} from "@/lib/training";
import type { IntegratedCalendarActivity } from "@/lib/training/calendar-v2";
import type { ActivityTelemetrySummary } from "@/lib/training/match";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import {
  buildSimilarSessionComparison,
  type SimilarSessionComparison,
} from "@/lib/training/progress-v5";
import {
  buildRacePreparationHub,
  type RacePrepEntry,
} from "@/lib/training/race-prep";
import { fetchRunWeatherContext } from "@/services/weather.service";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import {
  fetchSessionExercises,
  type SessionExercisesBundle,
} from "@/services/exercises.service";
import { secondaryRaceSchema } from "@/lib/training/onboarding-schema";
import type {
  CustomHeartRateZones,
  HrZonesSource,
  MorningWellnessSnapshot,
  PlanInput,
  RaceSurface,
  RiskTolerance,
  SecondaryRaceInput,
  SessionStatus,
  SessionStep,
  SessionType,
  TrainingPhase,
  TrainingZones,
} from "@/types/training";

const sessionStepSchema = z.object({
  label: z.string(),
  durationSec: z.number().optional(),
  distanceM: z.number().optional(),
  zone: z.enum([
    "easy",
    "marathon",
    "threshold",
    "interval",
    "repetition",
    "recovery",
    "strength",
    "mobility",
  ]),
  targetPaceLowS: z.number().optional(),
  targetPaceHighS: z.number().optional(),
  targetRpe: z.number().optional(),
  repeats: z.number().optional(),
  recoverySec: z.number().optional(),
});

const sessionStepsArraySchema = z.array(sessionStepSchema);

export function parseSessionSteps(raw: Json): SessionStep[] {
  const parsed = sessionStepsArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

function mapDbSessionRow(
  row: Database["public"]["Tables"]["sessions"]["Row"],
): DbSessionRow {
  return {
    id: row.id,
    planWeekId: row.plan_week_id,
    date: row.date,
    type: row.type as SessionType,
    title: row.title,
    purpose: row.purpose,
    plannedDistanceM: row.planned_distance_m,
    plannedDurationS: row.planned_duration_s,
    structure: parseSessionSteps(row.structure),
    targetPaceLowS: row.target_pace_low_s,
    targetPaceHighS: row.target_pace_high_s,
    targetRpe: row.target_rpe,
    status: row.status as SessionStatus,
    movedFrom: row.moved_from,
    coachNote: row.coach_note ?? null,
    tips: Array.isArray(row.tips)
      ? row.tips.filter((item): item is string => typeof item === "string")
      : [],
  };
}

export interface ActivePlanBundle {
  todayIso: string;
  timezone: string;
  cityKey: string | null;
  plan: {
    id: string;
    startDate: string;
    endDate: string;
    generatorVersion: string;
    version: number;
  };
  goal: {
    id: string;
    distanceM: number;
    raceDate: string | null;
    targetTimeS: number | null;
    surface: RaceSurface;
    eventName: string | null;
    elevationGainM: number | null;
    maxAltitudeM: number | null;
    secondaryRaces: SecondaryRaceInput[];
  } | null;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities?: IntegratedCalendarActivity[];
  fitnessMeta?: {
    vdot: number | null;
    longestRunM: number | null;
  };
  userHr?: {
    hrMax: number | null;
    hrRest: number | null;
    hrZones?: CustomHeartRateZones;
    hrZonesSource: HrZonesSource;
    capturedAt?: string | null;
  };
  morningWellness?: MorningWellnessSnapshot | null;
}

export async function fetchActivePlanBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ActivePlanBundle | null> {
  const [{ data: profile }, { data: planRow }] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone, city_key")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("plans")
      .select("id, goal_id, start_date, end_date, version, generator_version")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const cityKey = profile?.city_key ?? null;
  const todayIso = getTodayIsoInTimezone(timezone);

  if (!planRow) {
    return null;
  }

  const [
    { data: goalRow },
    { data: weekRows },
    { data: logRows },
    { data: fitnessRow },
    { data: activityRows },
  ] = await Promise.all([
    supabase
      .from("goals")
      .select(
        "id, distance_m, race_date, target_time_s, surface, event_name, elevation_gain_m, max_altitude_m, secondary_races",
      )
      .eq("id", planRow.goal_id)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("plan_weeks")
      .select(
        "id, week_index, phase, target_km, target_elevation_m, is_cutback",
      )
      .eq("plan_id", planRow.id)
      .eq("user_id", userId)
      .order("week_index", { ascending: true }),
    supabase
      .from("session_logs")
      .select(
        "session_id, actual_distance_m, actual_duration_s, rpe, feeling, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(120),
    supabase
      .from("fitness_snapshots")
      .select(
        "vdot, longest_run_m, hr_max, hr_rest, hr_zones, hr_zones_source, captured_at, resting_hr_latest, resting_hr_baseline, hrv_rmssd, hrv_baseline, sleep_secs, wellness_date",
      )
      .eq("user_id", userId)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("activities")
      .select(
        "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m",
      )
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(200),
  ]);

  const weeks: DbPlanWeekRow[] = (weekRows ?? []).map((w) => ({
    id: w.id,
    weekIndex: w.week_index,
    phase: w.phase as TrainingPhase,
    targetKm: Number(w.target_km),
    targetElevationM: w.target_elevation_m ?? null,
    isCutback: w.is_cutback,
  }));

  const weekIds = weeks.map((w) => w.id);
  let sessions: DbSessionRow[] = [];

  if (weekIds.length > 0) {
    const { data: sessionRows } = await supabase
      .from("sessions")
      .select("*")
      .in("plan_week_id", weekIds)
      .eq("user_id", userId)
      .order("date", { ascending: true });

    sessions = (sessionRows ?? []).map(mapDbSessionRow);
  }

  const logs: DbSessionLogSummary[] = (logRows ?? []).map((l) => ({
    sessionId: l.session_id,
    actualDistanceM: l.actual_distance_m,
    actualDurationS: l.actual_duration_s,
    rpe: l.rpe,
    feeling: l.feeling,
  }));

  return {
    todayIso,
    timezone,
    cityKey,
    plan: {
      id: planRow.id,
      startDate: planRow.start_date,
      endDate: planRow.end_date,
      generatorVersion: planRow.generator_version,
      version: planRow.version,
    },
    goal: goalRow
      ? {
          id: goalRow.id,
          distanceM: goalRow.distance_m,
          raceDate: goalRow.race_date,
          targetTimeS: goalRow.target_time_s,
          surface: goalRow.surface === "trail" ? "trail" : "road",
          eventName: goalRow.event_name ?? null,
          elevationGainM: goalRow.elevation_gain_m ?? null,
          maxAltitudeM: goalRow.max_altitude_m ?? null,
          secondaryRaces: Array.isArray(goalRow.secondary_races)
            ? goalRow.secondary_races
                .map((item) => {
                  const obj =
                    item && typeof item === "object"
                      ? (item as Record<string, unknown>)
                      : {};
                  return secondaryRaceSchema.safeParse({
                    ...obj,
                    surface: obj.surface === "trail" ? "trail" : "road",
                  });
                })
                .filter((res) => res.success)
                .map((res) => res.data)
            : [],
        }
      : null,
    weeks,
    sessions,
    logs,
    activities: (activityRows ?? []).map((a) => ({
      id: a.id,
      provider: a.provider,
      matchedSessionId: a.matched_session_id,
      startedAt: a.started_at,
      distanceM: a.distance_m,
      movingTimeS: a.moving_time_s,
      avgHr: a.avg_hr,
      elevationM: a.elevation_m,
    })),
    fitnessMeta: {
      vdot:
        fitnessRow?.vdot !== null && fitnessRow?.vdot !== undefined
          ? Number(fitnessRow.vdot)
          : null,
      longestRunM: fitnessRow?.longest_run_m ?? null,
    },
    userHr: fitnessRow
      ? {
          hrMax: fitnessRow.hr_max,
          hrRest: fitnessRow.hr_rest,
          hrZones: parseCustomHeartRateZones(fitnessRow.hr_zones),
          hrZonesSource:
            fitnessRow.hr_zones_source === "smartwatch_intervals" ||
            fitnessRow.hr_zones_source === "custom"
              ? fitnessRow.hr_zones_source
              : "estimated",
          capturedAt: fitnessRow.captured_at ?? null,
        }
      : undefined,
    morningWellness: fitnessRow?.wellness_date
      ? {
          wellnessDate: fitnessRow.wellness_date,
          restingHrLatest: fitnessRow.resting_hr_latest,
          restingHrBaseline: fitnessRow.resting_hr_baseline,
          hrvRmssd:
            fitnessRow.hrv_rmssd !== null ? Number(fitnessRow.hrv_rmssd) : null,
          hrvBaseline:
            fitnessRow.hrv_baseline !== null
              ? Number(fitnessRow.hrv_baseline)
              : null,
          sleepSecs: fitnessRow.sleep_secs,
        }
      : null,
  };
}

export interface SessionDetailBundle {
  todayIso: string;
  session: DbSessionRow;
  week: DbPlanWeekRow | null;
  plan: ActivePlanBundle["plan"];
  swapCandidates: DbSessionRow[];
  restDayDates: string[];
  logs: Array<{
    id: string;
    actualDistanceM: number | null;
    actualDurationS: number | null;
    rpe: number | null;
    feeling: string | null;
    notes: string | null;
    source: string;
    createdAt: string;
  }>;
  matchedActivity: {
    id: string;
    provider: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
    elevationM: number | null;
    aerobicDecouplingPct: number | null;
    startedAt: string;
    telemetry: ActivityTelemetrySummary | null;
  } | null;
  weatherContext: { tempC: number; dewPointC: number } | null;
  similarComparison: SimilarSessionComparison | null;
  exercisesBundle: SessionExercisesBundle;
  goal: ActivePlanBundle["goal"];
  userHr?: ActivePlanBundle["userHr"];
}

export async function fetchSessionDetailBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
  sessionId: string,
): Promise<SessionDetailBundle | null> {
  const bundle = await fetchActivePlanBundle(supabase, userId);
  if (!bundle) return null;

  const session = bundle.sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const week = bundle.weeks.find((w) => w.id === session.planWeekId) ?? null;

  // Candidate sessions within +/- 1 week for safe schedule swapping
  const currentWeekIdx = week?.weekIndex ?? 1;
  const nearbyWeekIds = new Set(
    bundle.weeks
      .filter((w) => Math.abs(w.weekIndex - currentWeekIdx) <= 1)
      .map((w) => w.id),
  );
  const swapCandidates = bundle.sessions.filter(
    (s) =>
      s.id !== session.id &&
      s.type !== "race" &&
      s.status !== "completed" &&
      s.date >= bundle.todayIso &&
      nearbyWeekIds.has(s.planWeekId),
  );

  // Also surface upcoming Rest Days (>= todayIso) in this/next week so Easy/Recovery runs can swap onto them
  const dow = getDayOfWeekIso(session.date);
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const currentMondayIso = addDaysIso(session.date, mondayOffset);
  const restDayDates: string[] = [];
  if (session.type === "easy" || session.type === "recovery") {
    for (let offset = 0; offset < 14; offset += 1) {
      const candDate = addDaysIso(currentMondayIso, offset);
      if (
        candDate < bundle.todayIso ||
        candDate < bundle.plan.startDate ||
        candDate > bundle.plan.endDate
      ) {
        continue;
      }
      const hasActiveNonRest = bundle.sessions.some(
        (s) =>
          s.date === candDate && s.type !== "rest" && s.status !== "skipped",
      );
      if (!hasActiveNonRest) {
        restDayDates.push(candDate);
      }
    }
  }

  const [
    { data: detailLogs },
    { data: matchedActivity },
    { data: recentActs },
    exercisesBundle,
  ] = await Promise.all([
    supabase
      .from("session_logs")
      .select(
        "id, actual_distance_m, actual_duration_s, rpe, feeling, notes, source, created_at",
      )
      .eq("session_id", session.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("activities")
      .select(
        "id, provider, distance_m, moving_time_s, avg_hr, elevation_m, aerobic_decoupling_pct, started_at, raw",
      )
      .eq("matched_session_id", session.id)
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("activities")
      .select(
        "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct",
      )
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(50),
    fetchSessionExercises(supabase, session.type),
  ]);

  const weatherContext = matchedActivity
    ? await fetchRunWeatherContext({
        startedAtIso: matchedActivity.started_at,
        timezone: bundle.timezone,
        cityKey: bundle.cityKey,
      })
    : null;

  const similarComparison = matchedActivity
    ? buildSimilarSessionComparison({
        currentSession: {
          id: session.id,
          type: session.type,
          date: session.date,
        },
        currentActivity: {
          id: matchedActivity.id,
          distanceM: matchedActivity.distance_m,
          movingTimeS: matchedActivity.moving_time_s,
          avgHr: matchedActivity.avg_hr,
          startedAt: matchedActivity.started_at,
        },
        historicalSessions: bundle.sessions,
        historicalActivities: (recentActs ?? []).map((a) => ({
          id: a.id,
          provider: a.provider,
          matchedSessionId: a.matched_session_id,
          startedAt: a.started_at,
          distanceM: a.distance_m,
          movingTimeS: a.moving_time_s,
          avgHr: a.avg_hr,
          elevationM: a.elevation_m,
          trimp: a.trimp !== null ? Number(a.trimp) : null,
          aerobicDecouplingPct:
            a.aerobic_decoupling_pct !== null
              ? Number(a.aerobic_decoupling_pct)
              : null,
        })),
      })
    : null;

  return {
    todayIso: bundle.todayIso,
    session,
    week,
    plan: bundle.plan,
    swapCandidates,
    restDayDates,
    logs: (detailLogs ?? []).map((row) => ({
      id: row.id,
      actualDistanceM: row.actual_distance_m,
      actualDurationS: row.actual_duration_s,
      rpe: row.rpe,
      feeling: row.feeling,
      notes: row.notes,
      source: row.source,
      createdAt: row.created_at,
    })),
    matchedActivity: matchedActivity
      ? {
          id: matchedActivity.id,
          provider: matchedActivity.provider,
          distanceM: matchedActivity.distance_m,
          movingTimeS: matchedActivity.moving_time_s,
          avgHr: matchedActivity.avg_hr,
          elevationM: matchedActivity.elevation_m,
          aerobicDecouplingPct:
            matchedActivity.aerobic_decoupling_pct !== null
              ? Number(matchedActivity.aerobic_decoupling_pct)
              : null,
          startedAt: matchedActivity.started_at,
          telemetry: (() => {
            const rawObj =
              matchedActivity.raw &&
              typeof matchedActivity.raw === "object" &&
              !Array.isArray(matchedActivity.raw)
                ? (matchedActivity.raw as Record<string, unknown>)
                : null;
            const summary = rawObj?.telemetrySummary;
            return summary &&
              typeof summary === "object" &&
              !Array.isArray(summary)
              ? (summary as ActivityTelemetrySummary)
              : null;
          })(),
        }
      : null,
    weatherContext,
    similarComparison,
    exercisesBundle,
    goal: bundle.goal,
    userHr: bundle.userHr,
  };
}

const RUNNING_COUNT_TYPES = new Set([
  "easy",
  "long_run",
  "tempo",
  "interval",
  "hill_strides",
  "recovery",
]);

export function inferRunsPerWeekFromSessions(
  sessions: ReadonlyArray<{
    planWeekId: string;
    type: string;
    movedFrom: string | null;
  }>,
  daysAvailableCount: number,
): number {
  const weekCounts = new Map<string, number>();
  for (const s of sessions) {
    if (!RUNNING_COUNT_TYPES.has(s.type) || s.movedFrom !== null) continue;
    weekCounts.set(s.planWeekId, (weekCounts.get(s.planWeekId) ?? 0) + 1);
  }
  const maxWeekRuns = Math.max(0, ...weekCounts.values());
  if (maxWeekRuns <= 0) {
    return Math.min(4, Math.max(2, daysAvailableCount));
  }
  return Math.min(daysAvailableCount, Math.max(2, maxWeekRuns));
}

/**
 * Loads reconstructed PlanInput & TrainingZones for validatePlan() during schedule edits.
 */
export async function fetchPlanValidationContext(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{
  bundle: ActivePlanBundle;
  input: PlanInput;
  zones: TrainingZones;
  level: "beginner" | "intermediate" | "advanced";
} | null> {
  const bundle = await fetchActivePlanBundle(supabase, userId);
  if (!bundle || !bundle.goal) return null;

  const [{ data: fitness }, { data: availability }, { data: profile }] =
    await Promise.all([
      supabase
        .from("fitness_snapshots")
        .select(
          "weekly_km_4w, longest_run_m, recent_race_distance_m, recent_race_time_s, vdot, hr_max, hr_rest, hr_zones, hr_zones_source, running_experience_months, previous_longest_run_m",
        )
        .eq("user_id", userId)
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("availability")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("min_run_distance_m, min_long_run_distance_m")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

  const rawMaxMap =
    availability?.max_minutes_by_day &&
    typeof availability.max_minutes_by_day === "object" &&
    !Array.isArray(availability.max_minutes_by_day)
      ? (availability.max_minutes_by_day as Record<string, unknown>)
      : {};

  const maxMinutesByDay: Partial<Record<number, number>> = {};
  for (const [k, v] of Object.entries(rawMaxMap)) {
    const dow = Number(k);
    if (
      Number.isInteger(dow) &&
      dow >= 0 &&
      dow <= 6 &&
      typeof v === "number"
    ) {
      maxMinutesByDay[dow] = v;
    }
  }

  const parsedCustomHrZones = parseCustomHeartRateZones(fitness?.hr_zones);
  const hrZonesSource = (fitness?.hr_zones_source ??
    (parsedCustomHrZones ? "custom" : "estimated")) as
    "smartwatch_intervals" | "custom" | "estimated";

  const fitnessInput: PlanInput["fitness"] = {
    weeklyKm4w: Number(fitness?.weekly_km_4w ?? 15),
    longestRunM: fitness?.longest_run_m ?? 5_000,
    runningExperienceMonths: fitness?.running_experience_months ?? undefined,
    previousLongestRunM: fitness?.previous_longest_run_m ?? undefined,
    recentRace:
      fitness?.recent_race_distance_m && fitness?.recent_race_time_s
        ? {
            distanceM: fitness.recent_race_distance_m,
            timeS: fitness.recent_race_time_s,
          }
        : undefined,
    hrMax: fitness?.hr_max ?? undefined,
    hrRest: fitness?.hr_rest ?? undefined,
    customHrZones: parsedCustomHrZones,
    hrZonesSource,
  };

  const daysAvailable = availability?.days_available ?? [1, 3, 5, 0];
  const runsPerWeek = inferRunsPerWeekFromSessions(
    bundle.sessions,
    daysAvailable.length,
  );

  const input: PlanInput = {
    goal: {
      distanceM: bundle.goal.distanceM,
      raceDate: bundle.goal.raceDate ?? undefined,
      targetTimeS: bundle.goal.targetTimeS ?? undefined,
      surface: bundle.goal.surface,
      eventName: bundle.goal.eventName ?? undefined,
      elevationGainM: bundle.goal.elevationGainM ?? undefined,
      maxAltitudeM: bundle.goal.maxAltitudeM ?? undefined,
      secondaryRaces: bundle.goal.secondaryRaces,
    },
    fitness: fitnessInput,
    availability: {
      daysAvailable,
      longRunDay: availability?.long_run_day ?? 0,
      maxMinutesByDay,
      runsPerWeek,
    },
    prefs: {
      riskTolerance: (availability?.risk_tolerance ??
        "normal") as RiskTolerance,
      strength: availability?.include_strength ?? true,
      mobility: availability?.include_mobility ?? true,
      minRunDistanceM: profile?.min_run_distance_m ?? undefined,
      minLongRunDistanceM: profile?.min_long_run_distance_m ?? undefined,
    },
    startDate: bundle.plan.startDate,
    blockWeeks:
      !bundle.goal.raceDate && bundle.weeks.length > 0
        ? bundle.weeks.length
        : undefined,
  };

  const zones = fitness?.vdot
    ? (() => {
        const base = deriveTrainingZonesFromVdot(Number(fitness.vdot), "vdot");
        if (parsedCustomHrZones) {
          base.zones.easy.targetHr = parsedCustomHrZones.easy;
          base.zones.marathon.targetHr = parsedCustomHrZones.marathon;
          base.zones.threshold.targetHr = parsedCustomHrZones.threshold;
          base.zones.interval.targetHr = parsedCustomHrZones.interval;
          if (parsedCustomHrZones.repetition) {
            base.zones.repetition.targetHr = parsedCustomHrZones.repetition;
          }
        }
        base.hrZonesSource = hrZonesSource;
        base.hrMax = fitnessInput.hrMax;
        base.hrRest = fitnessInput.hrRest;
        return base;
      })()
    : resolveTrainingZones({
        recentRace: fitnessInput.recentRace,
        goal: input.goal,
        hrMax: fitnessInput.hrMax,
        hrRest: fitnessInput.hrRest,
        customHrZones: parsedCustomHrZones,
        hrZonesSource,
      });

  return {
    bundle,
    input,
    zones,
    level: classifyRunnerLevel(fitnessInput),
  };
}

export interface RacePrepBundle {
  todayIso: string;
  timezone: string;
  goalId: string | null;
  races: RacePrepEntry[];
}

/**
 * FR-63: Fetches Countdown & Preparation hub data for active goal + secondary races,
 * reusing active plan bundle, longest verified activity distance, FR-51/FR-52 planner,
 * and persisted race_prep_checklists rows.
 */
export async function fetchRacePrepBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<RacePrepBundle | null> {
  const [bundle, { data: checklistRows }] = await Promise.all([
    fetchActivePlanBundle(supabase, userId),
    supabase
      .from("race_prep_checklists")
      .select("race_key, item_key, completed, completed_at")
      .eq("user_id", userId),
  ]);

  if (!bundle) {
    return null;
  }

  const maxActivityDist = (bundle.activities ?? []).reduce(
    (max, act) => (act.distanceM > max ? act.distanceM : max),
    0,
  );
  const longestVerifiedRunM = Math.max(
    maxActivityDist,
    bundle.fitnessMeta?.longestRunM ?? 0,
  );

  const vdot = bundle.fitnessMeta?.vdot ?? null;
  let predictedExpectedS: number | null = null;
  if (
    bundle.goal &&
    bundle.goal.surface === "road" &&
    bundle.goal.distanceM <= 42_195 &&
    vdot &&
    vdot > 0
  ) {
    const derived = deriveTrainingZonesFromVdot(vdot);
    const knownTimeS = Math.round(
      derived.zones.threshold.slowSecPerKm * 5 * 0.94,
    );
    predictedExpectedS = predictRaceTimeRange({
      knownDistanceM: 5_000,
      knownTimeS,
      targetDistanceM: bundle.goal.distanceM,
    }).expectedTimeS;
  }

  const targetHr = bundle.userHr?.hrZones?.marathon ?? null;

  const hub = buildRacePreparationHub({
    todayIso: bundle.todayIso,
    goal: bundle.goal,
    weeks: bundle.weeks,
    sessions: bundle.sessions,
    longestVerifiedRunM: longestVerifiedRunM > 0 ? longestVerifiedRunM : null,
    predictedExpectedS,
    targetHr,
    checklists: (checklistRows ?? []).map((r) => ({
      raceKey: r.race_key,
      itemKey: r.item_key,
      completed: r.completed,
      completedAt: r.completed_at,
    })),
  });

  return {
    todayIso: bundle.todayIso,
    timezone: bundle.timezone,
    goalId: hub.goalId,
    races: hub.races,
  };
}
