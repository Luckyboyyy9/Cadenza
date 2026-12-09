import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import {
  decryptSecret,
  encryptSecret,
  getServerTokenEncryptionKey,
} from "@/lib/auth/token-crypto";
import {
  fetchIntervalsActivities,
  fetchIntervalsAthlete,
  formatSessionToIntervalsWorkoutText,
  isIntervalsRunType,
  pushIntervalsWorkoutEvent,
} from "@/lib/integrations/intervals/client";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";
import { upsertActivityAndMatch } from "@/services/activity-import.service";
import { parseSessionSteps } from "@/services/plan-view.service";

export interface IntervalsSyncSummary {
  athleteId: string;
  athleteName: string | null;
  importedCount: number;
  matchedCount: number;
  adapted: boolean;
}

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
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
    daysBack: 56,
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
  const oldestIso = isoDaysAgo(options.daysBack ?? 28);

  const activities = await fetchIntervalsActivities({
    apiKey,
    athleteId,
    oldestIso,
    newestIso,
  });

  let importedCount = 0;
  let matchedCount = 0;

  for (const act of activities) {
    if (!isIntervalsRunType(act.type)) continue;
    const distanceM = Math.round(act.distance ?? 0);
    const movingTimeS = Math.round(act.moving_time ?? act.elapsed_time ?? 0);
    if (distanceM < 300 || movingTimeS < 60) continue;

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

    const result = await upsertActivityAndMatch({
      supabase: options.supabase,
      userId: options.userId,
      activity: {
        provider: "intervals_icu",
        externalId: `${athleteId}:${act.id}`,
        startedAtIso: act.start_date_local.endsWith("Z")
          ? act.start_date_local
          : `${act.start_date_local}+07:00`,
        distanceM,
        movingTimeS,
        avgHr,
        elevationM,
        aerobicDecouplingPct: decoupling,
        isRunSport: true,
        summaryMeta: {
          source: "intervals_icu",
          type: act.type ?? "Run",
          icu_training_load: act.icu_training_load ?? null,
        },
      },
    });

    importedCount += 1;
    if (result.matchedSessionId) {
      matchedCount += 1;
    }
  }

  let adapted = false;
  if (importedCount > 0) {
    const adaptRes = await evaluateAndApplyAdaptation({
      supabase: options.supabase,
      userId: options.userId,
    });
    adapted = adaptRes.adapted;
  }

  return {
    athleteId,
    importedCount,
    matchedCount,
    adapted,
  };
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
