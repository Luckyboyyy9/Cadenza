import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/database.types";
import {
  checkPlanFeasibility,
  computeHeartRateZones,
  generatePlan,
  validatePlan,
} from "@/lib/training";
import {
  isParqFlagged,
  onboardingPayloadSchema,
  summarizePlanPreview,
  toPlanInput,
  validateOnboardingDates,
  type OnboardingPayload,
  type OnboardingPlanSummary,
} from "@/lib/training/onboarding-schema";
import type { GeneratedPlan, PlanInput } from "@/types/training";

export function getTodayIsoInTimezone(
  timezone = "Asia/Jakarta",
  now: Date = new Date(),
): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
}

export interface PreviewPlanResult {
  input: PlanInput;
  plan: GeneratedPlan;
  summary: OnboardingPlanSummary;
}

export interface DistanceFloorOptions {
  minRunDistanceM?: number;
  minLongRunDistanceM?: number;
}

export function previewOnboardingPlan(
  rawPayload: unknown,
  todayIso: string,
  distanceFloors?: DistanceFloorOptions,
): PreviewPlanResult {
  const parsed = onboardingPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(first?.message ?? "Data onboarding belum valid.");
  }

  const dateError = validateOnboardingDates(parsed.data, todayIso);
  if (dateError) {
    throw new Error(dateError);
  }

  const baseInput = toPlanInput(parsed.data, todayIso);
  const input: PlanInput = distanceFloors
    ? {
        ...baseInput,
        prefs: {
          ...baseInput.prefs,
          ...(typeof distanceFloors.minRunDistanceM === "number"
            ? { minRunDistanceM: distanceFloors.minRunDistanceM }
            : {}),
          ...(typeof distanceFloors.minLongRunDistanceM === "number"
            ? { minLongRunDistanceM: distanceFloors.minLongRunDistanceM }
            : {}),
        },
      }
    : baseInput;
  const feasibility = checkPlanFeasibility(input);
  if (!feasibility.feasible) {
    throw new Error(
      feasibility.reason ??
        "Target jarak terlalu jauh untuk durasi persiapan saat ini. Tambah durasi minggu atau pilih jarak lebih dekat.",
    );
  }

  const plan = generatePlan(input);
  const validation = validatePlan(plan, input);

  if (!validation.valid) {
    throw new Error(
      validation.violations[0]?.message ??
        "Rencana latihan gagal melewati validasi keselamatan.",
    );
  }

  const flagged = isParqFlagged(parsed.data.parqAnswers);
  const summary = summarizePlanPreview(plan, input, flagged);

  return { input, plan, summary };
}

export interface PersistOnboardingOptions {
  supabase: SupabaseClient<Database>;
  userId: string;
  payload: OnboardingPayload;
  todayIso: string;
  distanceFloors?: DistanceFloorOptions;
}

export interface PersistOnboardingResult {
  goalId: string;
  planId: string;
  summary: OnboardingPlanSummary;
}

function toRecordJson<T>(value: T): NonNullable<Json> {
  return value as unknown as NonNullable<Json>;
}

export async function archiveActivePlanAndGoal(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { error: archivePlansError } = await supabase
    .from("plans")
    .update({ status: "archived" })
    .eq("user_id", userId)
    .eq("status", "active");

  if (archivePlansError) {
    throw new Error("Gagal mengarsipkan rencana sebelumnya.");
  }

  const { error: archiveGoalsError } = await supabase
    .from("goals")
    .update({ status: "archived" })
    .eq("user_id", userId)
    .eq("status", "active");

  if (archiveGoalsError) {
    throw new Error("Gagal mengarsipkan target sebelumnya.");
  }
}

export async function persistOnboardingPlan({
  supabase,
  userId,
  payload,
  todayIso,
  distanceFloors,
}: PersistOnboardingOptions): Promise<PersistOnboardingResult> {
  const { input, plan, summary } = previewOnboardingPlan(
    payload,
    todayIso,
    distanceFloors,
  );
  const parqFlagged = isParqFlagged(payload.parqAnswers);

  // 1. Record PAR-Q screening clearance on the user's profile
  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      user_id: userId,
      parq_cleared: !parqFlagged,
      parq_flagged: parqFlagged,
    },
    { onConflict: "user_id" },
  );

  if (profileError) {
    throw new Error("Gagal memperbarui kesiapan profil.");
  }

  // 2. Archive previous active plans & goals if user re-runs onboarding
  await archiveActivePlanAndGoal(supabase, userId);

  // 3. Determine next plan version cleanly
  const { data: latestPlans } = await supabase
    .from("plans")
    .select("version")
    .eq("user_id", userId)
    .order("version", { ascending: false })
    .limit(1);

  const nextVersion = (latestPlans?.[0]?.version ?? 0) + 1;

  // 4. Insert active goal
  const { data: goalRow, error: goalError } = await supabase
    .from("goals")
    .insert({
      user_id: userId,
      distance_m: input.goal.distanceM,
      race_date: input.goal.raceDate ?? null,
      target_time_s: input.goal.targetTimeS ?? null,
      surface: input.goal.surface ?? "road",
      event_name: input.goal.eventName ?? null,
      elevation_gain_m: input.goal.elevationGainM ?? null,
      max_altitude_m: input.goal.maxAltitudeM ?? null,
      secondary_races: toRecordJson(input.goal.secondaryRaces ?? []),
      status: "active",
    })
    .select("id")
    .single();

  if (goalError || !goalRow) {
    throw new Error("Gagal menyimpan target lomba.");
  }

  const persistedHrZones =
    input.fitness.customHrZones ??
    computeHeartRateZones({
      hrMax: input.fitness.hrMax ?? plan.zones.hrMax,
      hrRest: input.fitness.hrRest ?? plan.zones.hrRest,
    }).zones;

  // 5. Insert fitness snapshot
  const { error: fitnessError } = await supabase
    .from("fitness_snapshots")
    .insert({
      user_id: userId,
      weekly_km_4w: input.fitness.weeklyKm4w,
      longest_run_m: input.fitness.longestRunM,
      recent_race_distance_m: input.fitness.recentRace?.distanceM ?? null,
      recent_race_time_s: input.fitness.recentRace?.timeS ?? null,
      vdot: plan.zones.vdot,
      hr_max: input.fitness.hrMax ?? plan.zones.hrMax ?? null,
      hr_rest: input.fitness.hrRest ?? plan.zones.hrRest ?? null,
      hr_zones: toRecordJson(persistedHrZones),
      hr_zones_source: input.fitness.hrZonesSource ?? "estimated",
      running_experience_months: input.fitness.runningExperienceMonths ?? null,
      previous_longest_run_m: input.fitness.previousLongestRunM ?? null,
    });

  if (fitnessError) {
    throw new Error("Gagal menyimpan data kebugaran awal.");
  }

  // 6. Upsert schedule & preferences in availability
  const { error: availabilityError } = await supabase
    .from("availability")
    .upsert(
      {
        user_id: userId,
        days_available: input.availability.daysAvailable,
        long_run_day: input.availability.longRunDay,
        max_minutes_by_day: toRecordJson(input.availability.maxMinutesByDay),
        risk_tolerance: input.prefs.riskTolerance,
        include_strength: input.prefs.strength,
        include_mobility: input.prefs.mobility,
      },
      { onConflict: "user_id" },
    );

  if (availabilityError) {
    throw new Error("Gagal menyimpan jadwal dan preferensi latihan.");
  }

  // 7. Insert plan header
  const { data: planRow, error: planError } = await supabase
    .from("plans")
    .insert({
      user_id: userId,
      goal_id: goalRow.id,
      start_date: plan.startDate,
      end_date: plan.endDate,
      version: nextVersion,
      status: "active",
      generator_version: plan.generatorVersion,
    })
    .select("id")
    .single();

  if (planError || !planRow) {
    throw new Error("Gagal menyimpan rencana latihan.");
  }

  // 8. Batch insert plan_weeks
  const weekPayload: Database["public"]["Tables"]["plan_weeks"]["Insert"][] =
    plan.weeks.map((week) => ({
      plan_id: planRow.id,
      user_id: userId,
      week_index: week.weekIndex,
      phase: week.phase,
      target_km: week.targetKm,
      target_elevation_m: week.targetElevationM ?? null,
      is_cutback: week.isCutback,
    }));

  const { data: insertedWeeks, error: weeksError } = await supabase
    .from("plan_weeks")
    .insert(weekPayload)
    .select("id, week_index");

  if (
    weeksError ||
    !insertedWeeks ||
    insertedWeeks.length !== plan.weeks.length
  ) {
    throw new Error("Gagal menyimpan struktur minggu latihan.");
  }

  const weekIdByIndex = new Map<number, string>();
  for (const row of insertedWeeks) {
    weekIdByIndex.set(row.week_index, row.id);
  }

  // 9. Flatten & batch insert sessions safely in chunks of 100
  const sessionPayloads: Database["public"]["Tables"]["sessions"]["Insert"][] =
    [];

  for (const week of plan.weeks) {
    const planWeekId = weekIdByIndex.get(week.weekIndex);
    if (!planWeekId) {
      throw new Error("Referensi minggu latihan tidak ditemukan.");
    }

    for (const session of week.sessions) {
      sessionPayloads.push({
        plan_week_id: planWeekId,
        user_id: userId,
        date: session.date,
        type: session.type,
        title: session.title,
        purpose: session.purpose,
        planned_distance_m: session.plannedDistanceM,
        planned_duration_s: session.plannedDurationS,
        structure: toRecordJson(session.structure),
        target_pace_low_s: session.targetPaceLowS,
        target_pace_high_s: session.targetPaceHighS,
        target_rpe: session.targetRpe,
        status: session.status,
        moved_from: session.movedFrom,
      });
    }
  }

  const CHUNK_SIZE = 100;
  for (let i = 0; i < sessionPayloads.length; i += CHUNK_SIZE) {
    const chunk = sessionPayloads.slice(i, i + CHUNK_SIZE);
    const { error: sessionsError } = await supabase
      .from("sessions")
      .insert(chunk);
    if (sessionsError) {
      throw new Error("Gagal menyimpan jadwal sesi latihan.");
    }
  }

  return {
    goalId: goalRow.id,
    planId: planRow.id,
    summary,
  };
}
