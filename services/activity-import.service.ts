import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/database.types";
import {
  encryptSecret,
  getServerTokenEncryptionKey,
  hashSha256Hex,
} from "@/lib/auth/token-crypto";
import { parseSmartwatchActivityFile } from "@/lib/integrations/parsers/activity-parser";
import { getVapidConfig, sendWebPushToUser } from "@/lib/push/web-push";
import { calculateTrimp } from "@/lib/training/adapt";
import { matchSession } from "@/lib/training/match";
import { fetchActivePlanBundle } from "@/services/plan-view.service";

export type ActivityProvider =
  | "strava"
  | "fit_file"
  | "gpx_file"
  | "tcx_file"
  | "garmin"
  | "coros"
  | "intervals_icu";

export interface NormalizedActivityInput {
  provider: ActivityProvider;
  externalId: string;
  startedAtIso: string;
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  elevationM: number | null;
  aerobicDecouplingPct: number | null;
  isRunSport: boolean;
  /** Non-GPS metadata only (never store raw coordinates in activities) */
  summaryMeta?: Record<string, string | number | boolean | null>;
}

export interface UpsertActivityResult {
  activityId: string;
  isNewActivity: boolean;
  matchedSessionId: string | null;
  matchedSessionTitle: string | null;
  matchConfidence: "exact" | "close" | "none";
  trimp: number | null;
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  aerobicDecouplingPct: number | null;
}

export async function upsertActivityAndMatch(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  activity: NormalizedActivityInput;
}): Promise<UpsertActivityResult> {
  const { supabase, userId, activity } = options;

  const [
    { data: existingSelf },
    { data: fitness },
    bundle,
    { data: existingActivities },
  ] = await Promise.all([
    supabase
      .from("activities")
      .select("id")
      .eq("provider", activity.provider)
      .eq("external_id", activity.externalId)
      .maybeSingle(),
    supabase
      .from("fitness_snapshots")
      .select("hr_max, hr_rest")
      .eq("user_id", userId)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    fetchActivePlanBundle(supabase, userId),
    supabase
      .from("activities")
      .select("matched_session_id, external_id, provider")
      .eq("user_id", userId)
      .not("matched_session_id", "is", null),
  ]);

  const hrRest = fitness?.hr_rest ?? 55;
  const hrMax = fitness?.hr_max ?? 190;
  const trimp =
    activity.avgHr !== null
      ? calculateTrimp({
          durationS: activity.movingTimeS,
          avgHr: activity.avgHr,
          hrRest,
          hrMax,
        })
      : null;

  const alreadyMatchedIds = new Set<string>();
  let existingSelfMatch: string | null = null;
  for (const row of existingActivities ?? []) {
    if (
      row.provider === activity.provider &&
      row.external_id === activity.externalId
    ) {
      existingSelfMatch = row.matched_session_id;
    } else if (row.matched_session_id) {
      alreadyMatchedIds.add(row.matched_session_id);
    }
  }

  let matchedSessionId: string | null = existingSelfMatch;
  let matchConfidence: UpsertActivityResult["matchConfidence"] =
    existingSelfMatch ? "exact" : "none";
  let matchedSessionTitle: string | null = null;

  if (!matchedSessionId && bundle) {
    const match = matchSession({
      activity: {
        startedAtIso: activity.startedAtIso,
        distanceM: activity.distanceM,
        movingTimeS: activity.movingTimeS,
        isRunSport: activity.isRunSport,
      },
      candidateSessions: bundle.sessions,
      alreadyMatchedSessionIds: alreadyMatchedIds,
      timezone: bundle.timezone,
    });
    matchedSessionId = match.matchedSessionId;
    matchConfidence = match.confidence;
  }

  if (matchedSessionId && bundle) {
    matchedSessionTitle =
      bundle.sessions.find((s) => s.id === matchedSessionId)?.title ?? null;
  }

  const rawPayload = (activity.summaryMeta ?? {
    source: activity.provider,
    is_run: activity.isRunSport,
  }) as unknown as NonNullable<Json>;

  const { data: upserted, error: upsertError } = await supabase
    .from("activities")
    .upsert(
      {
        user_id: userId,
        provider: activity.provider,
        external_id: activity.externalId,
        started_at: activity.startedAtIso,
        distance_m: activity.distanceM,
        moving_time_s: activity.movingTimeS,
        avg_hr: activity.avgHr,
        elevation_m: activity.elevationM,
        trimp,
        aerobic_decoupling_pct: activity.aerobicDecouplingPct,
        raw: rawPayload,
        matched_session_id: matchedSessionId,
      },
      { onConflict: "provider,external_id" },
    )
    .select("id")
    .single();

  if (upsertError || !upserted) {
    throw new Error("Gagal menyimpan aktivitas ke database.");
  }

  // Update matched planned session status and idempotent log
  if (matchedSessionId) {
    await supabase
      .from("sessions")
      .update({ status: "completed" })
      .eq("id", matchedSessionId)
      .eq("user_id", userId);

    const logSource = activity.provider === "strava" ? "strava" : "file_import";

    const { data: existingLog } = await supabase
      .from("session_logs")
      .select("id")
      .eq("session_id", matchedSessionId)
      .eq("user_id", userId)
      .eq("source", logSource)
      .limit(1)
      .maybeSingle();

    if (!existingLog) {
      await supabase.from("session_logs").insert({
        session_id: matchedSessionId,
        user_id: userId,
        actual_distance_m: activity.distanceM,
        actual_duration_s: activity.movingTimeS,
        source: logSource,
      });
    }
  }

  const isNewActivity = !existingSelf;

  return {
    activityId: upserted.id,
    isNewActivity,
    matchedSessionId,
    matchedSessionTitle,
    matchConfidence,
    trimp,
    distanceM: activity.distanceM,
    movingTimeS: activity.movingTimeS,
    avgHr: activity.avgHr,
    aerobicDecouplingPct: activity.aerobicDecouplingPct,
  };
}

/**
 * Dispatches a Web Push notification when a brand new running activity arrives
 * in the background (via webhook/auto-ingest or scheduled watch sync).
 */
export async function notifyNewActivityReceived(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  result: UpsertActivityResult;
}): Promise<number> {
  const { result } = options;
  if (!result.isNewActivity || !getVapidConfig().configured) {
    return 0;
  }

  const km = (result.distanceM / 1000).toFixed(1).replace(".", ",");
  const mins = Math.max(1, Math.round(result.movingTimeS / 60));
  const body = result.matchedSessionTitle
    ? `Lari ${km} km (${mins} mnt) dicocokkan ke sesi "${result.matchedSessionTitle}".`
    : `Lari ${km} km (${mins} mnt) sudah masuk dan tercatat di Cadenza.`;

  try {
    const pushRes = await sendWebPushToUser({
      supabase: options.supabase,
      userId: options.userId,
      payload: {
        title: "Hasil lari masuk ke Cadenza",
        body,
        url: result.matchedSessionId
          ? `/plan/${result.matchedSessionId}`
          : "/progress",
      },
    });
    return pushRes.sent;
  } catch {
    return 0;
  }
}

export async function importUploadedActivityFile(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  filename: string;
  buffer: Buffer;
}): Promise<UpsertActivityResult> {
  const parsed = await parseSmartwatchActivityFile({
    filename: options.filename,
    buffer: options.buffer,
  });

  return upsertActivityAndMatch({
    supabase: options.supabase,
    userId: options.userId,
    activity: {
      provider: parsed.provider,
      externalId: parsed.externalId,
      startedAtIso: parsed.startedAtIso,
      distanceM: parsed.distanceM,
      movingTimeS: parsed.movingTimeS,
      avgHr: parsed.avgHr,
      elevationM: parsed.elevationM,
      aerobicDecouplingPct: parsed.aerobicDecouplingPct,
      isRunSport: parsed.isRunSport,
      summaryMeta: {
        filename_ext: parsed.provider,
        sample_count: parsed.sampleCount,
      },
    },
  });
}

export async function generatePersonalWatchSyncToken(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{ rawToken: string }> {
  const rawToken = `cad_watch_${randomBytes(24).toString("base64url")}`;
  const tokenHash = hashSha256Hex(rawToken);
  const encryptedToken = encryptSecret(rawToken, getServerTokenEncryptionKey());

  const { error } = await options.supabase.from("integrations").upsert(
    {
      user_id: options.userId,
      provider: "garmin",
      external_user_id: tokenHash,
      access_token_enc: encryptedToken,
      refresh_token_enc: "personal_sync_v1",
      expires_at: "2099-12-31T00:00:00.000Z",
      scope: "activity:ingest",
      status: "active",
    },
    { onConflict: "user_id,provider" },
  );

  if (error) {
    throw new Error("Gagal membuat token sinkronisasi smartwatch.");
  }

  return { rawToken };
}

export async function revokePersonalWatchSyncToken(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<void> {
  await options.supabase
    .from("integrations")
    .delete()
    .eq("user_id", options.userId)
    .eq("provider", "garmin");
}

export interface IntegrationOverviewData {
  intervalsConnected: boolean;
  intervalsAthleteId: string | null;
  intervalsUpdatedAt: string | null;
  stravaConnected: boolean;
  stravaAthleteId: string | null;
  stravaUpdatedAt: string | null;
  watchTokenConfigured: boolean;
  watchTokenUpdatedAt: string | null;
  recentActivities: Array<{
    id: string;
    provider: string;
    startedAt: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
    trimp: number | null;
    aerobicDecouplingPct: number | null;
    matchedSessionId: string | null;
  }>;
}

export async function fetchIntegrationOverview(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<IntegrationOverviewData> {
  const [{ data: integrations }, { data: recentRows }] = await Promise.all([
    supabase
      .from("integrations")
      .select("provider, external_user_id, status, updated_at")
      .eq("user_id", userId),
    supabase
      .from("activities")
      .select(
        "id, provider, started_at, distance_m, moving_time_s, avg_hr, trimp, aerobic_decoupling_pct, matched_session_id",
      )
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(8),
  ]);

  const intervals = (integrations ?? []).find(
    (i) => i.provider === "intervals_icu" && i.status === "active",
  );
  const strava = (integrations ?? []).find(
    (i) => i.provider === "strava" && i.status === "active",
  );
  const watchToken = (integrations ?? []).find(
    (i) => i.provider === "garmin" && i.status === "active",
  );

  return {
    intervalsConnected: Boolean(intervals),
    intervalsAthleteId: intervals?.external_user_id ?? null,
    intervalsUpdatedAt: intervals?.updated_at ?? null,
    stravaConnected: Boolean(strava),
    stravaAthleteId: strava?.external_user_id ?? null,
    stravaUpdatedAt: strava?.updated_at ?? null,
    watchTokenConfigured: Boolean(watchToken),
    watchTokenUpdatedAt: watchToken?.updated_at ?? null,
    recentActivities: (recentRows ?? []).map((row) => ({
      id: row.id,
      provider: row.provider,
      startedAt: row.started_at,
      distanceM: row.distance_m,
      movingTimeS: row.moving_time_s,
      avgHr: row.avg_hr,
      trimp: row.trimp !== null ? Number(row.trimp) : null,
      aerobicDecouplingPct:
        row.aerobic_decoupling_pct !== null
          ? Number(row.aerobic_decoupling_pct)
          : null,
      matchedSessionId: row.matched_session_id,
    })),
  };
}
