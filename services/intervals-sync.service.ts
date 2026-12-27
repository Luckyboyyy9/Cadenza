import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/database.types";
import {
  decryptSecret,
  encryptSecret,
  getServerTokenEncryptionKey,
} from "@/lib/auth/token-crypto";
import {
  fetchIntervalsActivitiesDetailed,
  fetchIntervalsActivityTelemetry,
  fetchIntervalsAthlete,
  fetchIntervalsRunHrSettings,
  fetchIntervalsWellness,
  formatSessionToIntervalsWorkoutText,
  isIntervalsRunType,
  isIntervalsStrengthOrMobilityType,
  pushIntervalsWorkoutEvent,
} from "@/lib/integrations/intervals/client";
import { mapWatchHrZonesToTrainingZones } from "@/lib/training/zones";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";
import {
  notifyNewActivityReceived,
  upsertActivitiesBatch,
  type NormalizedActivityInput,
} from "@/services/activity-import.service";
import { parseSessionSteps } from "@/services/plan-view.service";

export interface IntervalsSyncSummary {
  athleteId: string;
  athleteName: string | null;
  totalFetchedFromIntervals: number;
  importedCount: number;
  newlyImportedCount: number;
  matchedCount: number;
  stravaRestrictedCount: number;
  syncDaysBack: number;
  adapted: boolean;
  latestNewDistanceM: number | null;
  latestMatchedTitle: string | null;
}

function getTimezoneOffsetSuffix(timezone: string | null | undefined): string {
  if (timezone === "Asia/Makassar") return "+08:00";
  if (timezone === "Asia/Jayapura") return "+09:00";
  return "+07:00";
}

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function toJsonRecord<T>(value: T): NonNullable<Json> {
  return value as unknown as NonNullable<Json>;
}

async function syncWatchHrZonesFromIntervals(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  apiKey: string;
  athleteId: string;
}): Promise<void> {
  try {
    const [hrSettings, { data: latestSnapshot }] = await Promise.all([
      fetchIntervalsRunHrSettings({
        apiKey: options.apiKey,
        athleteId: options.athleteId,
      }),
      options.supabase
        .from("fitness_snapshots")
        .select("id, hr_zones, hr_zones_source")
        .eq("user_id", options.userId)
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const mapped = mapWatchHrZonesToTrainingZones({
      hrZones: hrSettings.hrZones,
      maxHr: hrSettings.maxHr,
      lthr: hrSettings.lthr,
      restingHr: hrSettings.restingHr,
    });

    if (!mapped.isWatchDerived && latestSnapshot?.hr_zones) {
      return;
    }

    // Never overwrite explicit custom smartwatch zones edited/saved by the user
    if (latestSnapshot?.hr_zones_source === "custom") {
      return;
    }

    const source = mapped.isWatchDerived ? "smartwatch_intervals" : "estimated";

    if (latestSnapshot?.id) {
      await options.supabase
        .from("fitness_snapshots")
        .update({
          hr_max: mapped.hrMax,
          hr_rest: mapped.hrRest,
          hr_zones: toJsonRecord(mapped.zones),
          hr_zones_source: source,
        })
        .eq("id", latestSnapshot.id)
        .eq("user_id", options.userId);
    } else {
      await options.supabase.from("fitness_snapshots").insert({
        user_id: options.userId,
        weekly_km_4w: 0,
        longest_run_m: 0,
        hr_max: mapped.hrMax,
        hr_rest: mapped.hrRest,
        hr_zones: toJsonRecord(mapped.zones),
        hr_zones_source: source,
      });
    }
  } catch {
    // Non-fatal: activity sync still proceeds if Intervals sport settings are temporarily unreachable
  }
}

export async function ensureIntervalsHrZonesSynced(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<void> {
  const { data: integration } = await options.supabase
    .from("integrations")
    .select("external_user_id, access_token_enc, status")
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu")
    .eq("status", "active")
    .maybeSingle();

  if (!integration?.access_token_enc) return;

  const encKey = getServerTokenEncryptionKey();
  const apiKey = decryptSecret(integration.access_token_enc, encKey);
  await syncWatchHrZonesFromIntervals({
    supabase: options.supabase,
    userId: options.userId,
    apiKey,
    athleteId: integration.external_user_id ?? "0",
  });
}

export async function connectIntervalsIcu(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  apiKey: string;
  athleteId?: string | null;
}): Promise<IntervalsSyncSummary> {
  const cleanKey = options.apiKey.trim();
  if (cleanKey.length < 6) {
    throw new Error("API Key Intervals.icu terlalu pendek.");
  }

  const athlete = await fetchIntervalsAthlete({
    apiKey: cleanKey,
    athleteId: options.athleteId,
  });

  const encKey = getServerTokenEncryptionKey();
  const encryptedApiKey = encryptSecret(cleanKey, encKey);

  const { error } = await options.supabase.from("integrations").upsert(
    {
      user_id: options.userId,
      provider: "intervals_icu",
      external_user_id: athlete.id,
      access_token_enc: encryptedApiKey,
      refresh_token_enc: "intervals_api_key_v1",
      expires_at: "2099-12-31T00:00:00.000Z",
      scope: athlete.name ?? null,
      status: "active",
    },
    { onConflict: "user_id,provider" },
  );

  if (error) {
    throw new Error("Gagal menyimpan kredensial Intervals.icu.");
  }

  const syncResult = await syncIntervalsRecentActivities({
    supabase: options.supabase,
    userId: options.userId,
    daysBack: 1095,
    skipPushNotifications: true,
  });

  return {
    ...syncResult,
    athleteName: athlete.name ?? null,
  };
}

export async function syncIntervalsRecentActivities(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  daysBack?: number;
  skipPushNotifications?: boolean;
}): Promise<Omit<IntervalsSyncSummary, "athleteName">> {
  const { data: integration } = await options.supabase
    .from("integrations")
    .select("external_user_id, access_token_enc, status")
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu")
    .maybeSingle();

  if (
    !integration ||
    integration.status !== "active" ||
    !integration.access_token_enc
  ) {
    throw new Error("Koneksi Intervals.icu tidak aktif.");
  }

  const encKey = getServerTokenEncryptionKey();
  const apiKey = decryptSecret(integration.access_token_enc, encKey);
  const athleteId = integration.external_user_id ?? "0";
  const newestIso = new Date(Date.now() + 86_400_000)
    .toISOString()
    .slice(0, 10);

  let effectiveDaysBack = options.daysBack;
  if (effectiveDaysBack === undefined) {
    const cutoffIso = isoDaysAgo(185);
    const { data: olderAct } = await options.supabase
      .from("activities")
      .select("id")
      .eq("user_id", options.userId)
      .eq("provider", "intervals_icu")
      .lt("started_at", cutoffIso)
      .limit(1)
      .maybeSingle();
    effectiveDaysBack = olderAct ? 30 : 1095;
  }

  const oldestIso = isoDaysAgo(effectiveDaysBack);

  const [activityFetchResult, wellnessSummary, { data: profileRow }] =
    await Promise.all([
      fetchIntervalsActivitiesDetailed({
        apiKey,
        athleteId,
        oldestIso,
        newestIso,
      }),
      fetchIntervalsWellness({
        apiKey,
        athleteId,
        oldestIso: isoDaysAgo(21),
        newestIso,
      }).catch(() => null),
      options.supabase
        .from("profiles")
        .select("timezone")
        .eq("user_id", options.userId)
        .maybeSingle(),
      syncWatchHrZonesFromIntervals({
        supabase: options.supabase,
        userId: options.userId,
        apiKey,
        athleteId,
      }),
    ]);

  const { activities, stravaRestrictedCount } = activityFetchResult;
  const tzOffsetSuffix = getTimezoneOffsetSuffix(profileRow?.timezone);

  const normalizedActivities: NormalizedActivityInput[] = [];
  for (const act of activities) {
    const isRun = isIntervalsRunType(act.type);
    const isStrengthOrMobility =
      !isRun && isIntervalsStrengthOrMobilityType(act.type);
    if (!isRun && !isStrengthOrMobility) continue;

    const distanceM = Math.round(act.distance ?? 0);
    const movingTimeS = Math.round(act.moving_time ?? act.elapsed_time ?? 0);
    if (isRun && (distanceM < 300 || movingTimeS < 60)) continue;
    if (isStrengthOrMobility && movingTimeS < 300) continue;

    const avgHr =
      act.average_heartrate && act.average_heartrate > 30
        ? Math.round(act.average_heartrate)
        : null;
    const elevationM =
      act.total_elevation_gain !== null &&
      act.total_elevation_gain !== undefined
        ? Math.round(act.total_elevation_gain)
        : null;
    const decoupling =
      act.decoupling !== null && act.decoupling !== undefined
        ? Math.round(act.decoupling * 100) / 100
        : null;

    const hasTzOffset = /([Zz]|[+-]\d{2}:?\d{2})$/.test(act.start_date_local);
    normalizedActivities.push({
      provider: "intervals_icu",
      externalId: `${athleteId}:${act.id}`,
      startedAtIso: hasTzOffset
        ? act.start_date_local
        : `${act.start_date_local}${tzOffsetSuffix}`,
      distanceM,
      movingTimeS,
      avgHr,
      elevationM,
      aerobicDecouplingPct: decoupling,
      isRunSport: isRun,
      summaryMeta: {
        source: "intervals_icu",
        type: act.type ?? (isRun ? "Run" : "WeightTraining"),
        activityName: act.name ?? null,
        icu_training_load: act.icu_training_load ?? null,
      },
    });
  }

  const results = await upsertActivitiesBatch({
    supabase: options.supabase,
    userId: options.userId,
    activities: normalizedActivities,
  });

  const importedCount = results.length;
  let newlyImportedCount = 0;
  let matchedCount = 0;
  let latestNewDistanceM: number | null = null;
  let latestMatchedTitle: string | null = null;
  const newResults: typeof results = [];

  for (const result of results) {
    if (result.matchedSessionId) {
      matchedCount += 1;
    }
    if (result.isNewActivity) {
      newlyImportedCount += 1;
      latestNewDistanceM = result.distanceM;
      latestMatchedTitle = result.matchedSessionTitle;
      newResults.push(result);
    }
  }

  if (!options.skipPushNotifications && newResults.length > 0) {
    await Promise.all(
      newResults.map((result) =>
        notifyNewActivityReceived({
          supabase: options.supabase,
          userId: options.userId,
          result,
        }),
      ),
    );
  }

  await enrichMissingIntervalsTelemetry({
    supabase: options.supabase,
    userId: options.userId,
    apiKey,
    maxActivities: 12,
  }).catch(() => 0);

  // Persist morning wellness metrics & historical longest run into latest fitness snapshot
  const historicalMaxRunM = normalizedActivities.reduce(
    (max, a) => (a.isRunSport ? Math.max(max, a.distanceM) : max),
    0,
  );
  if (wellnessSummary || historicalMaxRunM > 0) {
    const { data: snap } = await options.supabase
      .from("fitness_snapshots")
      .select("id, previous_longest_run_m")
      .eq("user_id", options.userId)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const mergedPrevLongestM = Math.max(
      snap?.previous_longest_run_m ?? 0,
      historicalMaxRunM,
    );

    const patch: Database["public"]["Tables"]["fitness_snapshots"]["Update"] = {
      ...(mergedPrevLongestM > 0
        ? { previous_longest_run_m: mergedPrevLongestM }
        : {}),
      ...(wellnessSummary
        ? {
            resting_hr_latest: wellnessSummary.restingHrLatest,
            resting_hr_baseline: wellnessSummary.restingHrBaseline,
            hrv_rmssd: wellnessSummary.hrvRmssd,
            hrv_baseline: wellnessSummary.hrvBaseline,
            sleep_secs: wellnessSummary.sleepSecs,
            wellness_date: wellnessSummary.wellnessDate,
          }
        : {}),
    };

    if (snap?.id && Object.keys(patch).length > 0) {
      await options.supabase
        .from("fitness_snapshots")
        .update(patch)
        .eq("id", snap.id)
        .eq("user_id", options.userId);
    } else if (!snap?.id && Object.keys(patch).length > 0) {
      await options.supabase.from("fitness_snapshots").insert({
        user_id: options.userId,
        weekly_km_4w: 0,
        longest_run_m: 0,
        ...patch,
      });
    }
  }

  await options.supabase
    .from("integrations")
    .update({ updated_at: new Date().toISOString() })
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu");

  let adapted = false;
  if (newlyImportedCount > 0) {
    const adaptRes = await evaluateAndApplyAdaptation({
      supabase: options.supabase,
      userId: options.userId,
    });
    adapted = adaptRes.adapted;
  }

  return {
    athleteId,
    totalFetchedFromIntervals: activities.length,
    importedCount,
    newlyImportedCount,
    matchedCount,
    stravaRestrictedCount,
    syncDaysBack: effectiveDaysBack,
    adapted,
    latestNewDistanceM,
    latestMatchedTitle,
  };
}

/**
 * Lightweight background check on /today or /progress visit with cooldown
 * so newly finished Garmin/COROS runs appear immediately without manual clicks.
 */
export async function maybeAutoSyncIntervalsOnVisit(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  cooldownMinutes?: number;
}): Promise<{
  synced: boolean;
  newlyImportedCount: number;
  latestNewDistanceM: number | null;
  latestMatchedTitle: string | null;
}> {
  const cooldownMs = (options.cooldownMinutes ?? 2) * 60_000;
  const { data: integration } = await options.supabase
    .from("integrations")
    .select("id, status, updated_at")
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu")
    .eq("status", "active")
    .maybeSingle();

  if (!integration) {
    return {
      synced: false,
      newlyImportedCount: 0,
      latestNewDistanceM: null,
      latestMatchedTitle: null,
    };
  }

  const lastSyncMs = Date.parse(integration.updated_at ?? "");
  if (Number.isFinite(lastSyncMs) && Date.now() - lastSyncMs < cooldownMs) {
    return {
      synced: false,
      newlyImportedCount: 0,
      latestNewDistanceM: null,
      latestMatchedTitle: null,
    };
  }

  try {
    const cutoffIso = isoDaysAgo(185);
    const { data: olderAct } = await options.supabase
      .from("activities")
      .select("id")
      .eq("user_id", options.userId)
      .eq("provider", "intervals_icu")
      .lt("started_at", cutoffIso)
      .limit(1)
      .maybeSingle();

    const res = await syncIntervalsRecentActivities({
      supabase: options.supabase,
      userId: options.userId,
      daysBack: olderAct ? 3 : 1095,
      skipPushNotifications: true,
    });
    return {
      synced: true,
      newlyImportedCount: res.newlyImportedCount,
      latestNewDistanceM: res.latestNewDistanceM,
      latestMatchedTitle: res.latestMatchedTitle,
    };
  } catch {
    return {
      synced: false,
      newlyImportedCount: 0,
      latestNewDistanceM: null,
      latestMatchedTitle: null,
    };
  }
}

export async function disconnectIntervalsIcu(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<void> {
  await options.supabase
    .from("integrations")
    .delete()
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu");
}

export async function pushSessionWorkoutToIntervals(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
}): Promise<{ eventId: string; athleteId: string }> {
  const [{ data: integration }, { data: sessionRow }] = await Promise.all([
    options.supabase
      .from("integrations")
      .select("external_user_id, access_token_enc, status")
      .eq("user_id", options.userId)
      .eq("provider", "intervals_icu")
      .maybeSingle(),
    options.supabase
      .from("sessions")
      .select(
        "id, date, title, purpose, planned_distance_m, planned_duration_s, target_pace_low_s, target_pace_high_s, structure",
      )
      .eq("id", options.sessionId)
      .eq("user_id", options.userId)
      .maybeSingle(),
  ]);

  if (
    !integration ||
    integration.status !== "active" ||
    !integration.access_token_enc
  ) {
    throw new Error(
      "Sambungkan Intervals.icu di halaman Profil terlebih dahulu untuk mengirim sesi ke jam tangan.",
    );
  }
  if (!sessionRow) {
    throw new Error("Sesi latihan tidak ditemukan.");
  }

  const encKey = getServerTokenEncryptionKey();
  const apiKey = decryptSecret(integration.access_token_enc, encKey);
  const athleteId = integration.external_user_id ?? "0";
  const structure = parseSessionSteps(sessionRow.structure);

  const description = formatSessionToIntervalsWorkoutText({
    title: sessionRow.title,
    purpose: sessionRow.purpose,
    plannedDistanceM: sessionRow.planned_distance_m,
    plannedDurationS: sessionRow.planned_duration_s,
    targetPaceLowS: sessionRow.target_pace_low_s,
    targetPaceHighS: sessionRow.target_pace_high_s,
    structure,
  });

  const pushed = await pushIntervalsWorkoutEvent({
    apiKey,
    athleteId,
    dateIso: sessionRow.date,
    name: `Cadenza: ${sessionRow.title}`,
    description,
  });

  return {
    eventId: pushed.id,
    athleteId,
  };
}

/**
 * Backfills per-second telemetrySummary (5K splits + continuous fastest 5K/10K/21K segments)
 * from Intervals.icu streams for qualifying runs >= 4.9 km, prioritizing fastest runs first.
 */
export async function enrichMissingIntervalsTelemetry(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  apiKey?: string;
  maxActivities?: number;
}): Promise<number> {
  let apiKey = options.apiKey;
  if (!apiKey) {
    const { data: integration } = await options.supabase
      .from("integrations")
      .select("access_token_enc, status")
      .eq("user_id", options.userId)
      .eq("provider", "intervals_icu")
      .eq("status", "active")
      .maybeSingle();

    if (!integration?.access_token_enc) {
      return 0;
    }
    const encKey = getServerTokenEncryptionKey();
    apiKey = decryptSecret(integration.access_token_enc, encKey);
  }

  const { data: candidates } = await options.supabase
    .from("activities")
    .select("id, external_id, distance_m, moving_time_s, started_at, raw")
    .eq("user_id", options.userId)
    .eq("provider", "intervals_icu")
    .gte("distance_m", 1_000)
    .gt("moving_time_s", 0)
    .order("started_at", { ascending: false });

  if (!candidates || candidates.length === 0) {
    return 0;
  }

  const pending = candidates
    .filter((row) => {
      const rawObj =
        row.raw && typeof row.raw === "object" && !Array.isArray(row.raw)
          ? (row.raw as Record<string, Json | undefined>)
          : null;
      return (
        !rawObj?.telemetrySummary ||
        rawObj?.intervalsLapVersion !== 2 ||
        rawObj?.intervalsStreamChecked !== true
      );
    })
    .slice(0, options.maxActivities ?? 12);

  if (pending.length === 0) {
    return 0;
  }

  let updatedCount = 0;
  const BATCH_SIZE = 4;

  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const chunk = pending.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      chunk.map(async (row) => {
        const rawActivityId = row.external_id.includes(":")
          ? (row.external_id.split(":").pop() ?? row.external_id)
          : row.external_id;

        const telemetry = await fetchIntervalsActivityTelemetry({
          apiKey,
          activityId: rawActivityId,
        }).catch(() => null);

        const baseRaw =
          row.raw && typeof row.raw === "object" && !Array.isArray(row.raw)
            ? (row.raw as Record<string, Json | undefined>)
            : {};

        const nextRaw: Record<string, Json | undefined> = {
          ...baseRaw,
          intervalsStreamChecked: true,
          intervalsLapVersion: 2,
          ...(telemetry ? { telemetrySummary: toJsonRecord(telemetry) } : {}),
        };

        const { error } = await options.supabase
          .from("activities")
          .update({ raw: toJsonRecord(nextRaw) })
          .eq("id", row.id)
          .eq("user_id", options.userId);

        if (!error && telemetry) {
          updatedCount += 1;
        }
      }),
    );
  }

  return updatedCount;
}
