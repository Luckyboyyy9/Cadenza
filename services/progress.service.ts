import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/database.types";
import { telemetrySummarySchema } from "@/lib/integrations/parsers/activity-parser";
import type { ActivityTelemetrySummary } from "@/lib/training/match";
import {
  buildProgressBundle,
  type ProgressActivityInput,
  type ProgressBundle,
} from "@/lib/training/progress";
import {
  buildRaceRecapStats,
  buildRaceReports,
  buildTwelveWeekCalendarHeatmap,
  computePersonalRecords,
  enrichManualRaceEntriesWithWatchTelemetry,
  listWatchRaceCandidates,
  type PersonalRecordItem,
  type RaceActivityWithRaw,
  type RaceRecapStats,
  type RaceReportSummary,
  type TwelveWeekConsistencyCalendar,
  type WatchRaceCandidate,
} from "@/lib/training/progress-v5";
import {
  buildPersonalMilestonesTimeline,
  type MilestoneCategory,
  type MilestoneTimelineItem,
} from "@/lib/training/milestones";
import {
  buildComparableWorkoutCandidates,
  type WorkoutComparisonCandidate,
} from "@/lib/training/comparison";
import { parseCustomHeartRateZones } from "@/lib/training/zones";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import type { RaceSurface } from "@/types/training";

export interface FullProgressBundle extends ProgressBundle {
  calendarHeatmap: TwelveWeekConsistencyCalendar;
  raceReports: RaceReportSummary[];
  raceRecapStats: RaceRecapStats;
  watchRaceCandidates: WatchRaceCandidate[];
  personalRecords: PersonalRecordItem[];
}

export interface WorkoutComparisonPageBundle {
  timezone: string;
  candidates: WorkoutComparisonCandidate[];
}

export interface PersonalMilestonesPageBundle {
  timezone: string;
  visible: MilestoneTimelineItem[];
  hidden: MilestoneTimelineItem[];
  activitiesForLink: Array<{
    id: string;
    dateIso: string;
    label: string;
  }>;
  raceCount: number;
}

export function parseRawActivityMeta(raw: Json): {
  telemetrySummary: ActivityTelemetrySummary | null;
  isRaceFlag: boolean;
  raceName: string | null;
  surface: RaceSurface | null;
  notes: string | null;
  activityType: string | null;
  activityName: string | null;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      telemetrySummary: null,
      isRaceFlag: false,
      raceName: null,
      surface: null,
      notes: null,
      activityType: null,
      activityName: null,
    };
  }
  const obj = raw as Record<string, Json | undefined>;
  const telParsed = telemetrySummarySchema.safeParse(obj.telemetrySummary);
  let telemetrySummary: ActivityTelemetrySummary | null = null;
  if (telParsed.success) {
    const rawTel = obj.telemetrySummary as Record<string, unknown>;
    telemetrySummary = {
      ...telParsed.data,
      ...(typeof rawTel.avgCadenceSpm === "number"
        ? { avgCadenceSpm: rawTel.avgCadenceSpm }
        : {}),
      ...(typeof rawTel.maxHr === "number" ? { maxHr: rawTel.maxHr } : {}),
      ...(typeof rawTel.avgStrideM === "number"
        ? { avgStrideM: rawTel.avgStrideM }
        : {}),
      ...(typeof rawTel.calories === "number"
        ? { calories: rawTel.calories }
        : {}),
      ...(Array.isArray(rawTel.hrZoneTimesSec)
        ? { hrZoneTimesSec: rawTel.hrZoneTimesSec as number[] }
        : {}),
      ...(Array.isArray(rawTel.laps)
        ? { laps: rawTel.laps as ActivityTelemetrySummary["laps"] }
        : {}),
      ...(Array.isArray(rawTel.kmSplits)
        ? { kmSplits: rawTel.kmSplits as ActivityTelemetrySummary["kmSplits"] }
        : {}),
    };
  }
  const typeVal = typeof obj.type === "string" ? obj.type.toLowerCase() : "";
  const activityType =
    typeof obj.type === "string" && obj.type.trim().length > 0
      ? obj.type.trim()
      : null;
  const activityName =
    typeof obj.activityName === "string" && obj.activityName.trim().length > 0
      ? obj.activityName.trim()
      : typeof obj.name === "string" && obj.name.trim().length > 0
        ? obj.name.trim()
        : null;
  const isRaceFlag =
    obj.is_race_result === true || obj.is_race === true || typeVal === "race";
  const raceName =
    typeof obj.race_name === "string" && obj.race_name.trim().length > 0
      ? obj.race_name.trim()
      : null;
  const surface: RaceSurface | null =
    obj.surface === "trail"
      ? "trail"
      : obj.surface === "road"
        ? "road"
        : typeVal.includes("trail")
          ? "trail"
          : null;
  const notes =
    typeof obj.notes === "string" && obj.notes.trim().length > 0
      ? obj.notes.trim()
      : null;

  return {
    telemetrySummary,
    isRaceFlag,
    raceName,
    surface,
    notes,
    activityType,
    activityName,
  };
}

export async function fetchUserProgressBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<FullProgressBundle | null> {
  const [
    bundle,
    { data: profile },
    { data: fitnessRows },
    { data: activityRows },
  ] = await Promise.all([
    fetchActivePlanBundle(supabase, userId),
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("fitness_snapshots")
      .select(
        "weekly_km_4w, recent_race_distance_m, recent_race_time_s, vdot, hr_max, hr_rest, hr_zones, captured_at",
      )
      .eq("user_id", userId)
      .order("captured_at", { ascending: false })
      .limit(2),
    supabase
      .from("activities")
      .select(
        "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct, raw",
      )
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(500),
  ]);

  const fitness = fitnessRows?.[0] ?? null;
  const previousFitness = fitnessRows?.[1] ?? null;

  const enrichedActivities: RaceActivityWithRaw[] = (activityRows ?? []).map(
    (a) => {
      const meta = parseRawActivityMeta(a.raw);
      return {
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
        telemetrySummary: meta.telemetrySummary,
        isRaceFlag: meta.isRaceFlag,
        raceName: meta.raceName,
        surface: meta.surface,
        notes: meta.notes,
        activityType: meta.activityType,
        activityName: meta.activityName,
      };
    },
  );

  const activities: ProgressActivityInput[] = enrichedActivities;

  if (!bundle && activities.length === 0) {
    return null;
  }

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const todayIso = bundle?.todayIso ?? getTodayIsoInTimezone(timezone);
  const nowHour = (() => {
    try {
      const hourStr = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        hour12: false,
      }).format(new Date());
      const parsed = Number(hourStr);
      return Number.isFinite(parsed) ? parsed : 12;
    } catch {
      return 12;
    }
  })();

  const base = buildProgressBundle({
    weeks: bundle?.weeks ?? [],
    sessions: bundle?.sessions ?? [],
    logs: bundle?.logs ?? [],
    activities,
    todayIso,
    timezone,
    nowHour,
    vdot: fitness?.vdot ? Number(fitness.vdot) : null,
    recentRace:
      fitness?.recent_race_distance_m && fitness?.recent_race_time_s
        ? {
            distanceM: fitness.recent_race_distance_m,
            timeS: fitness.recent_race_time_s,
          }
        : undefined,
    goal: bundle?.goal
      ? {
          distanceM: bundle.goal.distanceM,
          targetTimeS: bundle.goal.targetTimeS ?? undefined,
          surface: bundle.goal.surface,
        }
      : undefined,
    weeklyKm4w: fitness?.weekly_km_4w
      ? Number(fitness.weekly_km_4w)
      : undefined,
    hrZones: parseCustomHeartRateZones(fitness?.hr_zones),
    hrMax: fitness?.hr_max ?? null,
    hrRest: fitness?.hr_rest ?? null,
  });

  const calendarHeatmap = buildTwelveWeekCalendarHeatmap({
    weeks: bundle?.weeks ?? [],
    sessions: bundle?.sessions ?? [],
    consistency: base.consistency,
    todayIso,
    hasActivePlan: base.hasActivePlan,
    activities,
    timezone,
  });

  // Fallback synthetic race entry from latest logged race result if no race activity matched that distance/time
  const preRaceVdot = previousFitness?.vdot
    ? Number(previousFitness.vdot)
    : fitness?.vdot
      ? Number(fitness.vdot)
      : null;

  let raceInputs = enrichedActivities;
  const hasExplicitRaceAct = enrichedActivities.some((a) => {
    const matched = a.matchedSessionId
      ? bundle?.sessions.find((s) => s.id === a.matchedSessionId)
      : undefined;
    return matched?.type === "race" || a.isRaceFlag === true;
  });

  if (
    !hasExplicitRaceAct &&
    fitness?.recent_race_distance_m &&
    fitness?.recent_race_time_s
  ) {
    raceInputs = [
      {
        id: "snapshot-race-latest",
        provider: "manual",
        matchedSessionId: null,
        startedAt: fitness.captured_at,
        distanceM: fitness.recent_race_distance_m,
        movingTimeS: fitness.recent_race_time_s,
        avgHr: null,
        trimp: null,
        aerobicDecouplingPct: null,
        isRaceFlag: true,
        telemetrySummary: null,
      },
      ...enrichedActivities,
    ];
  }

  const enrichedRaceInputs = enrichManualRaceEntriesWithWatchTelemetry(
    raceInputs,
    timezone,
  );

  const raceReports = buildRaceReports({
    activities: enrichedRaceInputs,
    sessions: bundle?.sessions ?? [],
    preRaceVdot,
    preRaceWeeklyKm4w: fitness?.weekly_km_4w
      ? Number(fitness.weekly_km_4w)
      : null,
    mainRaceDate: bundle?.goal?.raceDate ?? null,
    secondaryRaceDates: (bundle?.goal?.secondaryRaces ?? []).map((r) => r.date),
    suppressPredictions: Boolean(base.predictionsDisabledReason),
    timezone,
  });

  const personalRecords = computePersonalRecords({
    activities: enrichedActivities,
    timezone,
  });

  const raceRecapStats = buildRaceRecapStats(raceReports, personalRecords);
  const watchRaceCandidates = listWatchRaceCandidates(
    enrichedActivities,
    bundle?.sessions ?? [],
    timezone,
  );

  return {
    ...base,
    calendarHeatmap,
    raceReports,
    raceRecapStats,
    watchRaceCandidates,
    personalRecords,
  };
}

/**
 * FR-61: Fetches normalized workout comparison candidates + telemetry + session RPE.
 */
export async function fetchWorkoutComparisonBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<WorkoutComparisonPageBundle> {
  const [bundle, { data: profile }, { data: activityRows }] = await Promise.all(
    [
      fetchActivePlanBundle(supabase, userId),
      supabase
        .from("profiles")
        .select("timezone")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("activities")
        .select(
          "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct, raw",
        )
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(200),
    ],
  );

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const enriched: RaceActivityWithRaw[] = (activityRows ?? []).map((a) => {
    const meta = parseRawActivityMeta(a.raw);
    return {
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
      telemetrySummary: meta.telemetrySummary,
      isRaceFlag: meta.isRaceFlag,
      raceName: meta.raceName,
      surface: meta.surface,
      notes: meta.notes,
      activityType: meta.activityType,
      activityName: meta.activityName,
    };
  });

  const candidates = buildComparableWorkoutCandidates({
    activities: enriched,
    sessions: bundle?.sessions ?? [],
    logs: (bundle?.logs ?? []).map((l) => ({
      sessionId: l.sessionId,
      rpe: l.rpe,
      feeling: l.feeling,
    })),
    timezone,
  });

  return { timezone, candidates };
}

/**
 * FR-65: Fetches chronological personal running milestones merged with user overrides/manual entries.
 */
export async function fetchPersonalMilestonesBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<PersonalMilestonesPageBundle> {
  const [
    progress,
    { data: profile },
    { data: activityRows },
    { data: milestoneRows },
  ] = await Promise.all([
    fetchUserProgressBundle(supabase, userId),
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("activities")
      .select(
        "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct, raw",
      )
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(500),
    supabase
      .from("personal_milestones")
      .select(
        "id, milestone_key, category, title, description, achieved_date, source_activity_id, source_type, is_hidden",
      )
      .eq("user_id", userId)
      .order("achieved_date", { ascending: false }),
  ]);

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const enriched: RaceActivityWithRaw[] = (activityRows ?? []).map((a) => {
    const meta = parseRawActivityMeta(a.raw);
    return {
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
      telemetrySummary: meta.telemetrySummary,
      isRaceFlag: meta.isRaceFlag,
      raceName: meta.raceName,
      surface: meta.surface,
      notes: meta.notes,
    };
  });

  const personalRecords =
    progress?.personalRecords ??
    computePersonalRecords({ activities: enriched, timezone });

  const timeline = buildPersonalMilestonesTimeline({
    activities: enriched,
    sessions: [],
    raceReports: progress?.raceReports ?? [],
    personalRecords,
    overrides: (milestoneRows ?? []).map((r) => ({
      id: r.id,
      milestoneKey: r.milestone_key,
      category: r.category as MilestoneCategory,
      title: r.title,
      description: r.description,
      achievedDate: r.achieved_date,
      sourceActivityId: r.source_activity_id,
      sourceType: r.source_type === "watch" ? "watch" : "manual",
      isHidden: r.is_hidden,
    })),
    timezone,
  });

  const activitiesForLink = enriched.slice(0, 60).map((act) => {
    const km = (act.distanceM / 1000).toFixed(1).replace(".", ",");
    const dateIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(act.startedAt));
    return {
      id: act.id,
      dateIso,
      label: `${dateIso} · ${km} km (${act.provider === "manual" ? "Manual" : "Jam Tangan"})`,
    };
  });

  return {
    timezone,
    visible: timeline.visible,
    hidden: timeline.hidden,
    activitiesForLink,
    raceCount: progress?.raceReports.length ?? 0,
  };
}
