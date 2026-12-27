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
  | "intervals_icu"
  | "fitbit"
  | "apple_health";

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
  summaryMeta?: Record<string, Json>;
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

export async function upsertActivitiesBatch(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  activities: NormalizedActivityInput[];
  alwaysUpsertExisting?: boolean;
}): Promise<UpsertActivityResult[]> {
  const {
    supabase,
    userId,
    activities,
    alwaysUpsertExisting = false,
  } = options;
  if (activities.length === 0) {
    return [];
  }

  // Deduplicate within the incoming batch while preserving last-seen payload
  const dedupedMap = new Map<string, NormalizedActivityInput>();
  for (const act of activities) {
    dedupedMap.set(`${act.provider}:${act.externalId}`, act);
  }
  const deduped = [...dedupedMap.values()];

  const [{ data: fitness }, bundle, { data: existingActivities }] =
    await Promise.all([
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
        .select(
          "id, provider, external_id, matched_session_id, distance_m, moving_time_s, avg_hr, elevation_m, aerobic_decoupling_pct, raw",
        )
        .eq("user_id", userId),
    ]);

  const hrRest = fitness?.hr_rest ?? 55;
  const hrMax = fitness?.hr_max ?? 190;

  const existingByKey = new Map<
    string,
    NonNullable<typeof existingActivities>[number]
  >();
  const alreadyMatchedIds = new Set<string>();
  for (const row of existingActivities ?? []) {
    existingByKey.set(`${row.provider}:${row.external_id}`, row);
    if (row.matched_session_id) {
      alreadyMatchedIds.add(row.matched_session_id);
    }
  }

  interface PreparedActivity {
    key: string;
    activity: NormalizedActivityInput;
    existing: NonNullable<typeof existingActivities>[number] | undefined;
    isNewActivity: boolean;
    needsDbUpsert: boolean;
    needsSessionSync: boolean;
    trimp: number | null;
    matchedSessionId: string | null;
    matchedSessionTitle: string | null;
    matchConfidence: UpsertActivityResult["matchConfidence"];
  }

  const prepared: PreparedActivity[] = [];

  for (const activity of deduped) {
    const key = `${activity.provider}:${activity.externalId}`;
    const existing = existingByKey.get(key);
    const trimp =
      activity.avgHr !== null
        ? calculateTrimp({
            durationS: activity.movingTimeS,
            avgHr: activity.avgHr,
            hrRest,
            hrMax,
          })
        : null;

    let matchedSessionId: string | null = existing?.matched_session_id ?? null;
    let matchConfidence: UpsertActivityResult["matchConfidence"] =
      existing?.matched_session_id ? "exact" : "none";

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
      if (matchedSessionId) {
        alreadyMatchedIds.add(matchedSessionId);
      }
    }

    const matchedSessionTitle =
      matchedSessionId && bundle
        ? (bundle.sessions.find((s) => s.id === matchedSessionId)?.title ??
          null)
        : null;

    const isNewActivity = !existing;
    const newlyMatched =
      !existing?.matched_session_id && matchedSessionId !== null;
    const changedMetrics =
      !existing ||
      existing.distance_m !== activity.distanceM ||
      existing.moving_time_s !== activity.movingTimeS ||
      existing.avg_hr !== activity.avgHr ||
      existing.elevation_m !== activity.elevationM ||
      existing.aerobic_decoupling_pct !== activity.aerobicDecouplingPct;

    const existingRawObj =
      existing?.raw &&
      typeof existing.raw === "object" &&
      !Array.isArray(existing.raw)
        ? (existing.raw as Record<string, Json | undefined>)
        : null;
    const existingHasTelemetry = Boolean(existingRawObj?.telemetrySummary);
    const incomingHasTelemetry = Boolean(
      activity.summaryMeta?.telemetrySummary,
    );
    const needsTelemetryUpgrade = !existingHasTelemetry && incomingHasTelemetry;

    const needsDbUpsert =
      alwaysUpsertExisting ||
      isNewActivity ||
      newlyMatched ||
      changedMetrics ||
      needsTelemetryUpgrade;
    const needsSessionSync =
      matchedSessionId !== null && (isNewActivity || newlyMatched);

    prepared.push({
      key,
      activity,
      existing,
      isNewActivity,
      needsDbUpsert,
      needsSessionSync,
      trimp,
      matchedSessionId,
      matchedSessionTitle,
      matchConfidence,
    });
  }

  const toUpsert = prepared.filter((item) => item.needsDbUpsert);
  const upsertedIdByKey = new Map<string, string>();

  if (toUpsert.length > 0) {
    const upsertRows = toUpsert.map((item) => ({
      user_id: userId,
      provider: item.activity.provider,
      external_id: item.activity.externalId,
      started_at: item.activity.startedAtIso,
      distance_m: item.activity.distanceM,
      moving_time_s: item.activity.movingTimeS,
      avg_hr: item.activity.avgHr,
      elevation_m: item.activity.elevationM,
      trimp: item.trimp,
      aerobic_decoupling_pct: item.activity.aerobicDecouplingPct,
      raw: (item.activity.summaryMeta ?? {
        source: item.activity.provider,
        is_run: item.activity.isRunSport,
      }) as unknown as NonNullable<Json>,
      matched_session_id: item.matchedSessionId,
    }));

    const { data: upsertedRows, error: upsertError } = await supabase
      .from("activities")
      .upsert(upsertRows, { onConflict: "provider,external_id" })
      .select("id, provider, external_id");

    if (upsertError || !upsertedRows) {
      throw new Error("Gagal menyimpan aktivitas ke database.");
    }

    for (const row of upsertedRows) {
      upsertedIdByKey.set(`${row.provider}:${row.external_id}`, row.id);
    }
  }

  // Batch-update matched planned sessions and insert missing session logs
  const newlyMatchedItems = prepared.filter((item) => item.needsSessionSync);
  if (newlyMatchedItems.length > 0) {
    const uniqueSessionIds = [
      ...new Set(
        newlyMatchedItems
          .map((item) => item.matchedSessionId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    if (uniqueSessionIds.length > 0) {
      await supabase
        .from("sessions")
        .update({ status: "completed" })
        .in("id", uniqueSessionIds)
        .eq("user_id", userId);

      const { data: existingLogs } = await supabase
        .from("session_logs")
        .select("session_id, source")
        .in("session_id", uniqueSessionIds)
        .eq("user_id", userId);

      const existingLogKeys = new Set(
        (existingLogs ?? []).map((log) => `${log.session_id}:${log.source}`),
      );

      const logsToInsert = newlyMatchedItems
        .filter((item) => {
          if (!item.matchedSessionId) return false;
          const logSource =
            item.activity.provider === "strava" ? "strava" : "file_import";
          const logKey = `${item.matchedSessionId}:${logSource}`;
          if (existingLogKeys.has(logKey)) return false;
          existingLogKeys.add(logKey);
          return true;
        })
        .map((item) => ({
          session_id: item.matchedSessionId!,
          user_id: userId,
          actual_distance_m: item.activity.distanceM,
          actual_duration_s: item.activity.movingTimeS,
          source:
            item.activity.provider === "strava"
              ? ("strava" as const)
              : ("file_import" as const),
        }));

      if (logsToInsert.length > 0) {
        await supabase.from("session_logs").insert(logsToInsert);
      }
    }
  }

  return prepared.map((item) => {
    const resolvedId = upsertedIdByKey.get(item.key) ?? item.existing?.id ?? "";
    if (!resolvedId) {
      throw new Error("Gagal membaca ID aktivitas yang disimpan.");
    }
    return {
      activityId: resolvedId,
      isNewActivity: item.isNewActivity,
      matchedSessionId: item.matchedSessionId,
      matchedSessionTitle: item.matchedSessionTitle,
      matchConfidence: item.matchConfidence,
      trimp: item.trimp,
      distanceM: item.activity.distanceM,
      movingTimeS: item.activity.movingTimeS,
      avgHr: item.activity.avgHr,
      aerobicDecouplingPct: item.activity.aerobicDecouplingPct,
    };
  });
}

export async function upsertActivityAndMatch(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  activity: NormalizedActivityInput;
}): Promise<UpsertActivityResult> {
  const [res] = await upsertActivitiesBatch({
    supabase: options.supabase,
    userId: options.userId,
    activities: [options.activity],
    alwaysUpsertExisting: true,
  });
  return res!;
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
        ...(parsed.telemetrySummary
          ? {
              telemetrySummary: JSON.parse(
                JSON.stringify(parsed.telemetrySummary),
              ) as Json,
            }
          : {}),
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
  intervalsLastError: string | null;
  stravaConnected: boolean;
  stravaAthleteId: string | null;
  stravaUpdatedAt: string | null;
  stravaLastError: string | null;
  fitbitConnected: boolean;
  fitbitUpdatedAt: string | null;
  fitbitLastError: string | null;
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
      .select(
        "provider, external_user_id, status, updated_at, last_synced_at, last_sync_error",
      )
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
  const fitbit = (integrations ?? []).find(
    (i) => i.provider === "fitbit" && i.status === "active",
  );
  const watchToken = (integrations ?? []).find(
    (i) => i.provider === "garmin" && i.status === "active",
  );

  return {
    intervalsConnected: Boolean(intervals),
    intervalsAthleteId: intervals?.external_user_id ?? null,
    intervalsUpdatedAt:
      intervals?.last_synced_at ?? intervals?.updated_at ?? null,
    intervalsLastError: intervals?.last_sync_error ?? null,
    stravaConnected: Boolean(strava),
    stravaAthleteId: strava?.external_user_id ?? null,
    stravaUpdatedAt: strava?.last_synced_at ?? strava?.updated_at ?? null,
    stravaLastError: strava?.last_sync_error ?? null,
    fitbitConnected: Boolean(fitbit),
    fitbitUpdatedAt: fitbit?.last_synced_at ?? fitbit?.updated_at ?? null,
    fitbitLastError: fitbit?.last_sync_error ?? null,
    watchTokenConfigured: Boolean(watchToken),
    watchTokenUpdatedAt:
      watchToken?.last_synced_at ?? watchToken?.updated_at ?? null,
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
