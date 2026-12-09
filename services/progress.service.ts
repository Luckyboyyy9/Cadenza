import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import {
  buildProgressBundle,
  type ProgressActivityInput,
  type ProgressBundle,
} from "@/lib/training/progress";
import { parseCustomHeartRateZones } from "@/lib/training/zones";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchActivePlanBundle } from "@/services/plan-view.service";

export async function fetchUserProgressBundle(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ProgressBundle | null> {
  const [bundle, { data: profile }, { data: fitness }, { data: activityRows }] =
    await Promise.all([
      fetchActivePlanBundle(supabase, userId),
      supabase
        .from("profiles")
        .select("timezone")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("fitness_snapshots")
        .select(
          "weekly_km_4w, recent_race_distance_m, recent_race_time_s, vdot, hr_max, hr_rest, hr_zones",
        )
        .eq("user_id", userId)
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("activities")
        .select(
          "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct",
        )
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(80),
    ]);

  const activities: ProgressActivityInput[] = (activityRows ?? []).map((a) => ({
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
  }));

  if (!bundle && activities.length === 0) {
    return null;
  }

  const todayIso =
    bundle?.todayIso ??
    getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");

  return buildProgressBundle({
    weeks: bundle?.weeks ?? [],
    sessions: bundle?.sessions ?? [],
    logs: bundle?.logs ?? [],
    activities,
    todayIso,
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
        }
      : undefined,
    weeklyKm4w: fitness?.weekly_km_4w
      ? Number(fitness.weekly_km_4w)
      : undefined,
    hrZones: parseCustomHeartRateZones(fitness?.hr_zones),
    hrMax: fitness?.hr_max ?? null,
    hrRest: fitness?.hr_rest ?? null,
  });
}
