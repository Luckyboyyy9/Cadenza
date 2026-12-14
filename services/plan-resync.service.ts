import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/database.types";
import { addDaysIso } from "@/lib/training/date";
import { generatePlan, checkPlanFeasibility } from "@/lib/training/generate";
import { computePlanResyncDiff } from "@/lib/training/plan-edit";
import { validateSecondaryRaceSchedule } from "@/lib/training/onboarding-schema";
import { validatePlan } from "@/lib/training/validate";
import { fetchPlanValidationContext } from "@/services/plan-view.service";
import type {
  PlanInput,
  RaceSurface,
  SecondaryRaceInput,
} from "@/types/training";

export interface NextGoalSpec {
  distanceM: number;
  raceDate: string | null;
  targetTimeS: number | null;
  surface: RaceSurface;
  eventName: string | null;
  elevationGainM: number | null;
  maxAltitudeM: number | null;
  secondaryRaces: SecondaryRaceInput[];
  blockWeeks?: number;
}

export type ResyncPlanResult =
  | {
      ok: false;
      status: number;
      error: string;
    }
  | {
      ok: true;
      goal: NextGoalSpec;
      endDate: string;
      totalWeeks: number;
      adjustedWeeks: number;
      insertedWeeks: number;
      removedWeeks: number;
      preservedProtectedDays: number;
    };

/**
 * Re-generates and validates the active training plan from a revised goal,
 * then applies a non-destructive diff to DB tables (`goals`, `plans`,
 * `plan_weeks`, `sessions`): past dates, completed sessions, and logged
 * sessions are always preserved intact.
 */
export async function resyncActivePlanWithNextGoal(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  nextGoal: NextGoalSpec;
  checkFeasibility?: boolean;
  existingCtx?: NonNullable<
    Awaited<ReturnType<typeof fetchPlanValidationContext>>
  >;
}): Promise<ResyncPlanResult> {
  const { supabase, userId, nextGoal, checkFeasibility = true } = params;

  const ctx =
    params.existingCtx ?? (await fetchPlanValidationContext(supabase, userId));
  if (!ctx || !ctx.bundle.goal) {
    return {
      ok: false,
      status: 404,
      error: "Rencana aktif tidak ditemukan.",
    };
  }

  const activeGoal = ctx.bundle.goal;
  const { bundle, input } = ctx;

  // Normalize targetTimeS per FR-49b (Road <= 42.2 km only)
  const normalizedTargetTimeS =
    nextGoal.surface === "road" && nextGoal.distanceM <= 42_200
      ? nextGoal.targetTimeS
      : null;

  // Normalize trail metadata
  const normalizedElevationGainM =
    nextGoal.surface === "trail" ? nextGoal.elevationGainM : null;
  const normalizedMaxAltitudeM =
    nextGoal.surface === "trail" ? nextGoal.maxAltitudeM : null;

  // Validate secondary races against new main goal (FR-48b)
  const resolvedBlockWeeks = nextGoal.raceDate
    ? undefined
    : (nextGoal.blockWeeks ?? input.blockWeeks ?? bundle.weeks.length);
  const blockMaxDateIso =
    nextGoal.raceDate || !resolvedBlockWeeks
      ? undefined
      : addDaysIso(input.startDate, resolvedBlockWeeks * 7 - 1);

  if (nextGoal.secondaryRaces.length > 0) {
    const accumulated: SecondaryRaceInput[] = [];
    for (const sr of nextGoal.secondaryRaces) {
      const err = validateSecondaryRaceSchedule({
        candidate: sr,
        mainDistanceM: nextGoal.distanceM,
        mainRaceDate: nextGoal.raceDate ?? undefined,
        blockMaxDateIso,
        todayIso: bundle.todayIso,
        otherRaces: accumulated,
      });
      if (err) {
        return { ok: false, status: 400, error: err };
      }
      accumulated.push(sr);
    }
  }

  const nextInput: PlanInput = {
    ...input,
    goal: {
      distanceM: nextGoal.distanceM,
      raceDate: nextGoal.raceDate ?? undefined,
      targetTimeS: normalizedTargetTimeS ?? undefined,
      surface: nextGoal.surface,
      eventName: nextGoal.eventName ?? undefined,
      elevationGainM: normalizedElevationGainM ?? undefined,
      maxAltitudeM: normalizedMaxAltitudeM ?? undefined,
      secondaryRaces: nextGoal.secondaryRaces,
    },
    blockWeeks: resolvedBlockWeeks,
  };

  if (checkFeasibility) {
    const feasibility = checkPlanFeasibility(nextInput);
    if (!feasibility.feasible) {
      return {
        ok: false,
        status: 422,
        error:
          feasibility.reason ??
          "Target waktu/jarak belum aman dicapai dari kondisi kebugaran awal dalam rentang minggu tersebut.",
      };
    }
  }

  const regenerated = generatePlan(nextInput);
  const validation = validatePlan(regenerated, nextInput);
  if (!validation.valid) {
    return {
      ok: false,
      status: 422,
      error:
        validation.violations[0]?.message ??
        "Pembaruan target membuat jadwal melanggar aturan keselamatan latihan.",
    };
  }

  const { data: logRows, error: logsErr } = await supabase
    .from("session_logs")
    .select("session_id")
    .eq("user_id", userId)
    .limit(500);

  if (logsErr) {
    return { ok: false, status: 500, error: logsErr.message };
  }

  const loggedSessionIds = new Set(
    (logRows ?? [])
      .map((l) => l.session_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );

  const diff = computePlanResyncDiff({
    todayIso: bundle.todayIso,
    dbWeeks: bundle.weeks,
    dbSessions: bundle.sessions,
    loggedSessionIds,
    generatedWeeks: regenerated.weeks,
  });

  // 1. Update goal record
  const { error: goalErr } = await supabase
    .from("goals")
    .update({
      distance_m: nextGoal.distanceM,
      race_date: nextGoal.raceDate,
      target_time_s: normalizedTargetTimeS,
      surface: nextGoal.surface,
      event_name: nextGoal.eventName,
      elevation_gain_m: normalizedElevationGainM,
      max_altitude_m: normalizedMaxAltitudeM,
      secondary_races: nextGoal.secondaryRaces as unknown as NonNullable<Json>,
    })
    .eq("id", activeGoal.id)
    .eq("user_id", userId);

  if (goalErr) {
    return { ok: false, status: 500, error: goalErr.message };
  }

  // 2. Update plan end_date
  const { error: planErr } = await supabase
    .from("plans")
    .update({
      end_date: regenerated.endDate,
    })
    .eq("id", bundle.plan.id)
    .eq("user_id", userId);

  if (planErr) {
    return { ok: false, status: 500, error: planErr.message };
  }

  // 3. Delete future uncompleted & unlogged sessions first (avoids FK blocks on deleted weeks)
  if (diff.deletableSessionIds.length > 0) {
    const { error: delErr } = await supabase
      .from("sessions")
      .delete()
      .eq("user_id", userId)
      .in("id", diff.deletableSessionIds);

    if (delErr) {
      return { ok: false, status: 500, error: delErr.message };
    }
  }

  // 4. Delete unused excess weeks (only if plan got shorter & week holds no protected sessions)
  if (diff.weekIdsToDelete.length > 0) {
    const { error: delWeeksErr } = await supabase
      .from("plan_weeks")
      .delete()
      .eq("user_id", userId)
      .in("id", diff.weekIdsToDelete);

    if (delWeeksErr) {
      return { ok: false, status: 500, error: delWeeksErr.message };
    }
  }

  // 5. Update current/future existing weeks
  await Promise.all(
    diff.weeksToUpdate.map((w) =>
      supabase
        .from("plan_weeks")
        .update({
          phase: w.phase,
          target_km: w.targetKm,
          target_elevation_m: w.targetElevationM,
          is_cutback: w.isCutback,
        })
        .eq("id", w.id)
        .eq("user_id", userId),
    ),
  );

  // 6. Insert newly extended weeks and map weekIndex -> plan_week_id
  const weekIndexToId = new Map<number, string>();
  for (const w of bundle.weeks) {
    weekIndexToId.set(w.weekIndex, w.id);
  }

  if (diff.weeksToInsert.length > 0) {
    const { data: insertedWeeks, error: insWeeksErr } = await supabase
      .from("plan_weeks")
      .insert(
        diff.weeksToInsert.map((w) => ({
          plan_id: bundle.plan.id,
          user_id: userId,
          week_index: w.weekIndex,
          phase: w.phase,
          target_km: w.targetKm,
          target_elevation_m: w.targetElevationM ?? null,
          is_cutback: w.isCutback,
        })),
      )
      .select("id, week_index");

    if (insWeeksErr) {
      return { ok: false, status: 500, error: insWeeksErr.message };
    }

    for (const iw of insertedWeeks ?? []) {
      weekIndexToId.set(iw.week_index, iw.id);
    }
  }

  // 7. Insert newly generated future sessions on unprotected dates
  const sessionPayloads: Database["public"]["Tables"]["sessions"]["Insert"][] =
    [];
  for (const item of diff.sessionsToInsert) {
    const planWeekId =
      item.existingPlanWeekId ?? weekIndexToId.get(item.weekIndex);
    if (!planWeekId) continue;

    sessionPayloads.push({
      plan_week_id: planWeekId,
      user_id: userId,
      date: item.session.date,
      type: item.session.type,
      title: item.session.title,
      purpose: item.session.purpose,
      planned_distance_m: item.session.plannedDistanceM,
      planned_duration_s: item.session.plannedDurationS,
      structure: item.session
        .structure as unknown as Database["public"]["Tables"]["sessions"]["Insert"]["structure"],
      target_pace_low_s: item.session.targetPaceLowS,
      target_pace_high_s: item.session.targetPaceHighS,
      target_rpe: item.session.targetRpe,
      status: item.session.status,
      moved_from: item.session.movedFrom,
    });
  }

  if (sessionPayloads.length > 0) {
    const { error: insSessErr } = await supabase
      .from("sessions")
      .insert(sessionPayloads);

    if (insSessErr) {
      return { ok: false, status: 500, error: insSessErr.message };
    }
  }

  return {
    ok: true,
    goal: {
      ...nextGoal,
      targetTimeS: normalizedTargetTimeS,
      elevationGainM: normalizedElevationGainM,
      maxAltitudeM: normalizedMaxAltitudeM,
    },
    endDate: regenerated.endDate,
    totalWeeks: regenerated.weeks.length,
    adjustedWeeks: diff.weeksToUpdate.length + diff.weeksToInsert.length,
    insertedWeeks: diff.weeksToInsert.length,
    removedWeeks: diff.weekIdsToDelete.length,
    preservedProtectedDays: diff.protectedDates.size,
  };
}
