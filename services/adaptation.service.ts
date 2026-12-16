import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/lib/db/database.types";
import { adaptPlan } from "@/lib/training/adapt";
import { diffDaysIso, getDayOfWeekIso } from "@/lib/training/date";
import { fetchPlanValidationContext } from "@/services/plan-view.service";
import type {
  ActualActivityLog,
  AdaptationSnapshot,
  FeelingRating,
  GeneratedPlan,
  PlannedSession,
  SessionType,
} from "@/types/training";

const HARD_TYPES = new Set<SessionType>([
  "tempo",
  "interval",
  "hill_strides",
  "race",
]);

function isSessionConsideredHard(
  type: SessionType,
  targetRpe?: number | null,
): boolean {
  if (type === "race") {
    return (targetRpe ?? 8) >= 7;
  }
  if (type === "hill_strides") {
    return (targetRpe ?? 5) >= 7;
  }
  return HARD_TYPES.has(type);
}

const sessionBackupSchema = z.object({
  id: z.string().uuid(),
  date: z.string(),
  type: z.string(),
  title: z.string(),
  purpose: z.string().nullable(),
  planned_distance_m: z.number().nullable(),
  planned_duration_s: z.number().nullable(),
  target_pace_low_s: z.number().nullable(),
  target_pace_high_s: z.number().nullable(),
  target_rpe: z.number().nullable(),
  status: z.string(),
  moved_from: z.string().nullable(),
});

const weekBackupSchema = z.object({
  id: z.string().uuid(),
  target_km: z.number(),
});

const adaptationBeforePayloadSchema = z.object({
  snapshot: z
    .object({
      weekIndex: z.number(),
      targetKm: z.number(),
      hardSessionCount: z.number(),
      vdot: z.number().nullable(),
      sessionStatuses: z.record(z.string(), z.string()),
    })
    .optional(),
  restoredSessions: z.array(sessionBackupSchema).default([]),
  restoredWeeks: z.array(weekBackupSchema).default([]),
});

export interface PendingAdaptationItem {
  id: string;
  planId: string;
  createdAt: string;
  reason: string;
  beforeTargetKm: number | null;
  afterTargetKm: number | null;
  actions: string[];
}

function toGeneratedPlan(
  ctx: NonNullable<Awaited<ReturnType<typeof fetchPlanValidationContext>>>,
): GeneratedPlan {
  const { bundle, zones, level } = ctx;
  const weekIdToIndex = new Map(bundle.weeks.map((w) => [w.id, w.weekIndex]));

  const weeks = bundle.weeks.map((week) => {
    const weekSessions: PlannedSession[] = bundle.sessions
      .filter((s) => s.planWeekId === week.id)
      .map((s) => ({
        id: s.id,
        weekIndex: weekIdToIndex.get(s.planWeekId) ?? week.weekIndex,
        date: s.date,
        dayOfWeek: getDayOfWeekIso(s.date),
        type: s.type,
        title: s.title,
        purpose: s.purpose ?? "",
        plannedDistanceM: s.plannedDistanceM ?? 0,
        plannedDurationS: s.plannedDurationS ?? 0,
        structure: s.structure,
        targetPaceLowS: s.targetPaceLowS,
        targetPaceHighS: s.targetPaceHighS,
        targetRpe: s.targetRpe,
        isHard: isSessionConsideredHard(s.type, s.targetRpe),
        status: s.status,
        movedFrom: s.movedFrom,
      }));

    return {
      weekIndex: week.weekIndex,
      startDate: weekSessions[0]?.date ?? bundle.plan.startDate,
      phase: week.phase,
      targetKm: week.targetKm,
      targetElevationM: week.targetElevationM ?? null,
      isCutback: week.isCutback,
      sessions: weekSessions,
    };
  });

  return {
    generatorVersion: bundle.plan.generatorVersion,
    level,
    startDate: bundle.plan.startDate,
    endDate: bundle.plan.endDate,
    zones,
    warnings: [],
    weeks,
  };
}

export async function fetchPendingAdaptation(
  supabase: SupabaseClient<Database>,
  userId: string,
  planId: string,
): Promise<PendingAdaptationItem | null> {
  const { data } = await supabase
    .from("adaptations")
    .select("id, plan_id, created_at, reason, before, after, accepted")
    .eq("user_id", userId)
    .eq("plan_id", planId)
    .is("accepted", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;

  const beforeObj =
    data.before &&
    typeof data.before === "object" &&
    !Array.isArray(data.before)
      ? (data.before as Record<string, unknown>)
      : {};
  const afterObj =
    data.after && typeof data.after === "object" && !Array.isArray(data.after)
      ? (data.after as Record<string, unknown>)
      : {};

  const beforeSnap =
    beforeObj.snapshot && typeof beforeObj.snapshot === "object"
      ? (beforeObj.snapshot as Partial<AdaptationSnapshot>)
      : (beforeObj as Partial<AdaptationSnapshot>);
  const afterSnap =
    afterObj.snapshot && typeof afterObj.snapshot === "object"
      ? (afterObj.snapshot as Partial<AdaptationSnapshot>)
      : (afterObj as Partial<AdaptationSnapshot>);

  const actions = Array.isArray(afterObj.actions)
    ? afterObj.actions.filter((a): a is string => typeof a === "string")
    : [];

  return {
    id: data.id,
    planId: data.plan_id,
    createdAt: data.created_at,
    reason: data.reason,
    beforeTargetKm:
      typeof beforeSnap.targetKm === "number" ? beforeSnap.targetKm : null,
    afterTargetKm:
      typeof afterSnap.targetKm === "number" ? afterSnap.targetKm : null,
    actions,
  };
}

export async function evaluateAndApplyAdaptation(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{
  adapted: boolean;
  adaptationId: string | null;
  reason: string | null;
}> {
  const { supabase, userId } = options;
  const ctx = await fetchPlanValidationContext(supabase, userId);
  if (!ctx) {
    return { adapted: false, adaptationId: null, reason: null };
  }

  const { bundle, input } = ctx;
  const plan = toGeneratedPlan(ctx);
  if (plan.weeks.length === 0) {
    return { adapted: false, adaptationId: null, reason: null };
  }

  const evaluationDateIso = bundle.todayIso;
  const currentWeekObj =
    plan.weeks.find((w) =>
      w.sessions.some((s) => s.date >= evaluationDateIso),
    ) ?? plan.weeks[plan.weeks.length - 1];
  const currentWeekIndex = currentWeekObj.weekIndex;

  // Missed running/scheduled sessions before today inside current week
  const missedSessionIds = currentWeekObj.sessions
    .filter((s) => s.status === "scheduled" && s.date < evaluationDateIso)
    .map((s) => s.id);

  // Build actual logs for current week from session_logs + latest activities
  const [{ data: weekLogs }, { data: latestActivity }, { data: profileRow }] =
    await Promise.all([
      supabase
        .from("session_logs")
        .select(
          "session_id, actual_distance_m, actual_duration_s, rpe, feeling, source, created_at",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("activities")
        .select(
          "matched_session_id, started_at, distance_m, moving_time_s, avg_hr, aerobic_decoupling_pct",
        )
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(15),
      supabase
        .from("profiles")
        .select("birth_year")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

  const currentYear = new Date().getUTCFullYear();
  const age =
    profileRow?.birth_year && profileRow.birth_year > 1920
      ? Math.max(15, Math.min(90, currentYear - profileRow.birth_year))
      : 30;
  const estHrMax = Math.round(208 - 0.7 * age);
  const estHrRest = 58;

  const activityBySessionId = new Map(
    (latestActivity ?? [])
      .filter((a) => Boolean(a.matched_session_id))
      .map((a) => [a.matched_session_id!, a]),
  );

  const sessionMap = new Map(bundle.sessions.map((s) => [s.id, s]));
  const currentWeekSessionIds = new Set(
    currentWeekObj.sessions.map((s) => s.id),
  );

  const logs: ActualActivityLog[] = (weekLogs ?? [])
    .filter((l) => currentWeekSessionIds.has(l.session_id))
    .map((l) => {
      const s = sessionMap.get(l.session_id);
      const act = activityBySessionId.get(l.session_id);
      const mappedSource: ActualActivityLog["source"] =
        l.source === "strava"
          ? "strava"
          : l.source === "manual"
            ? "manual"
            : "file_import";
      return {
        sessionId: l.session_id,
        date: s?.date ?? l.created_at.slice(0, 10),
        actualDistanceM: l.actual_distance_m ?? 0,
        actualDurationS: l.actual_duration_s ?? 0,
        rpe: l.rpe ?? undefined,
        feeling: (l.feeling ?? undefined) as FeelingRating | undefined,
        avgHr: act?.avg_hr ?? undefined,
        aerobicDecouplingPct: act?.aerobic_decoupling_pct ?? undefined,
        hrRest: estHrRest,
        hrMax: estHrMax,
        source: mappedSource,
      };
    });

  // Compute days since last completed activity
  const lastCompletedDate =
    latestActivity?.[0]?.started_at?.slice(0, 10) ??
    (weekLogs?.[0]?.created_at?.slice(0, 10) || null);
  const daysSinceLastActivity = lastCompletedDate
    ? Math.max(0, diffDaysIso(evaluationDateIso, lastCompletedDate))
    : 0;

  const result = adaptPlan({
    plan,
    input,
    currentWeekIndex,
    evaluationDateIso,
    logs,
    missedSessionIds,
    daysSinceLastActivity,
    morningWellness: bundle.morningWellness,
  });

  if (!result.changed || !result.validation.valid) {
    return { adapted: false, adaptationId: null, reason: null };
  }

  // Skip if this exact adaptation reason is already pending, accepted, or undone for this plan
  const { data: existingAdaptation } = await supabase
    .from("adaptations")
    .select("id, accepted")
    .eq("user_id", userId)
    .eq("plan_id", bundle.plan.id)
    .eq("reason", result.reason)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingAdaptation) {
    return {
      adapted: false,
      adaptationId:
        existingAdaptation.accepted === null ? existingAdaptation.id : null,
      reason: result.reason,
    };
  }

  // Determine exact changed DB rows for clean undo restore
  const originalSessionById = new Map(bundle.sessions.map((s) => [s.id, s]));
  const originalWeekByIndex = new Map(
    bundle.weeks.map((w) => [w.weekIndex, w]),
  );

  const restoredSessions: z.infer<typeof sessionBackupSchema>[] = [];
  const sessionUpdates: Array<{
    id: string;
    patch: Database["public"]["Tables"]["sessions"]["Update"];
  }> = [];

  for (const w of result.updatedPlan.weeks) {
    for (const updatedSession of w.sessions) {
      const orig = originalSessionById.get(updatedSession.id);
      if (!orig) continue;
      const changed =
        orig.date !== updatedSession.date ||
        orig.type !== updatedSession.type ||
        orig.title !== updatedSession.title ||
        (orig.plannedDistanceM ?? 0) !== updatedSession.plannedDistanceM ||
        (orig.plannedDurationS ?? 0) !== updatedSession.plannedDurationS ||
        orig.targetPaceLowS !== updatedSession.targetPaceLowS ||
        orig.targetPaceHighS !== updatedSession.targetPaceHighS ||
        orig.targetRpe !== updatedSession.targetRpe ||
        orig.status !== updatedSession.status ||
        orig.movedFrom !== updatedSession.movedFrom;

      if (!changed) continue;

      restoredSessions.push({
        id: orig.id,
        date: orig.date,
        type: orig.type,
        title: orig.title,
        purpose: orig.purpose,
        planned_distance_m: orig.plannedDistanceM,
        planned_duration_s: orig.plannedDurationS,
        target_pace_low_s: orig.targetPaceLowS,
        target_pace_high_s: orig.targetPaceHighS,
        target_rpe: orig.targetRpe,
        status: orig.status,
        moved_from: orig.movedFrom,
      });

      sessionUpdates.push({
        id: orig.id,
        patch: {
          date: updatedSession.date,
          type: updatedSession.type,
          title: updatedSession.title,
          purpose: updatedSession.purpose || orig.purpose,
          planned_distance_m: updatedSession.plannedDistanceM,
          planned_duration_s: updatedSession.plannedDurationS,
          target_pace_low_s: updatedSession.targetPaceLowS,
          target_pace_high_s: updatedSession.targetPaceHighS,
          target_rpe: updatedSession.targetRpe,
          status: updatedSession.status,
          moved_from: updatedSession.movedFrom,
        },
      });
    }
  }

  const restoredWeeks: z.infer<typeof weekBackupSchema>[] = [];
  const weekUpdates: Array<{ id: string; target_km: number }> = [];
  for (const w of result.updatedPlan.weeks) {
    const origW = originalWeekByIndex.get(w.weekIndex);
    if (!origW) continue;
    if (Math.abs(origW.targetKm - w.targetKm) >= 0.05) {
      restoredWeeks.push({ id: origW.id, target_km: origW.targetKm });
      weekUpdates.push({ id: origW.id, target_km: w.targetKm });
    }
  }

  if (sessionUpdates.length === 0 && weekUpdates.length === 0) {
    return { adapted: false, adaptationId: null, reason: null };
  }

  await Promise.all([
    ...sessionUpdates.map((u) =>
      supabase
        .from("sessions")
        .update(u.patch)
        .eq("id", u.id)
        .eq("user_id", userId),
    ),
    ...weekUpdates.map((w) =>
      supabase
        .from("plan_weeks")
        .update({ target_km: w.target_km })
        .eq("id", w.id)
        .eq("user_id", userId),
    ),
  ]);

  const { data: inserted, error: insertErr } = await supabase
    .from("adaptations")
    .insert({
      plan_id: bundle.plan.id,
      user_id: userId,
      reason: result.reason,
      before: {
        snapshot: result.before,
        restoredSessions,
        restoredWeeks,
      } as unknown as NonNullable<Json>,
      after: {
        snapshot: result.after,
        actions: result.actions,
      } as unknown as NonNullable<Json>,
      accepted: null,
    })
    .select("id")
    .single();

  if (insertErr) {
    throw new Error("Gagal menyimpan riwayat adaptasi rencana.");
  }

  return {
    adapted: true,
    adaptationId: inserted.id,
    reason: result.reason,
  };
}

export async function undoAdaptation(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  adaptationId: string;
}): Promise<void> {
  const { supabase, userId, adaptationId } = options;

  const { data: row, error } = await supabase
    .from("adaptations")
    .select("id, before, accepted")
    .eq("id", adaptationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !row) {
    throw new Error("Riwayat adaptasi tidak ditemukan.");
  }
  if (row.accepted === false) {
    return;
  }

  const parsedBefore = adaptationBeforePayloadSchema.safeParse(row.before);
  if (!parsedBefore.success) {
    throw new Error("Snapshot pemulihan adaptasi tidak valid.");
  }

  await Promise.all([
    ...parsedBefore.data.restoredSessions.map((s) =>
      supabase
        .from("sessions")
        .update({
          date: s.date,
          type: s.type,
          title: s.title,
          purpose: s.purpose,
          planned_distance_m: s.planned_distance_m,
          planned_duration_s: s.planned_duration_s,
          target_pace_low_s: s.target_pace_low_s,
          target_pace_high_s: s.target_pace_high_s,
          target_rpe: s.target_rpe,
          status: s.status,
          moved_from: s.moved_from,
        })
        .eq("id", s.id)
        .eq("user_id", userId),
    ),
    ...parsedBefore.data.restoredWeeks.map((w) =>
      supabase
        .from("plan_weeks")
        .update({ target_km: w.target_km })
        .eq("id", w.id)
        .eq("user_id", userId),
    ),
  ]);

  const { error: markErr } = await supabase
    .from("adaptations")
    .update({ accepted: false })
    .eq("id", adaptationId)
    .eq("user_id", userId);

  if (markErr) {
    throw new Error("Gagal menandai pembatalan adaptasi.");
  }
}

export async function acceptAdaptation(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  adaptationId: string;
}): Promise<void> {
  const { error } = await options.supabase
    .from("adaptations")
    .update({ accepted: true })
    .eq("id", options.adaptationId)
    .eq("user_id", options.userId);

  if (error) {
    throw new Error("Gagal mengonfirmasi adaptasi rencana.");
  }
}
