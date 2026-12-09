import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import { createAdminClient } from "@/lib/db/admin";
import {
  decryptSecret,
  encryptSecret,
  getServerTokenEncryptionKey,
} from "@/lib/auth/token-crypto";
import {
  deauthorizeStravaToken,
  fetchStravaActivitiesAfter,
  fetchStravaActivityById,
  isStravaRunSport,
  refreshStravaAccessToken,
  type StravaSummaryActivity,
  type StravaTokenResponse,
  type StravaWebhookEvent,
} from "@/lib/integrations/strava/client";
import { upsertActivityAndMatch } from "@/services/activity-import.service";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";

const BACKFILL_DAYS = 56; // 8 weeks per Prompt 4.1

export async function saveStravaTokens(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  tokenData: StravaTokenResponse;
}): Promise<void> {
  const { supabase, userId, tokenData } = options;
  const encKey = getServerTokenEncryptionKey();
  const athleteId = tokenData.athlete?.id
    ? String(tokenData.athlete.id)
    : "unknown";

  const { error } = await supabase.from("integrations").upsert(
    {
      user_id: userId,
      provider: "strava",
      external_user_id: athleteId,
      access_token_enc: encryptSecret(tokenData.access_token, encKey),
      refresh_token_enc: encryptSecret(tokenData.refresh_token, encKey),
      expires_at: new Date(tokenData.expires_at * 1000).toISOString(),
      scope: "read,activity:read_all",
      status: "active",
    },
    { onConflict: "user_id,provider" },
  );

  if (error) {
    throw new Error("Gagal menyimpan token Strava terenkripsi.");
  }
}

export async function getValidStravaAccessToken(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  nowMs?: number;
}): Promise<string> {
  const { supabase, userId, nowMs = Date.now() } = options;

  const { data: row, error } = await supabase
    .from("integrations")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "strava")
    .eq("status", "active")
    .maybeSingle();

  if (error || !row) {
    throw new Error("Akun Strava belum terhubung.");
  }

  const encKey = getServerTokenEncryptionKey();
  const expiresMs = Date.parse(row.expires_at);

  if (Number.isFinite(expiresMs) && expiresMs > nowMs + 120_000) {
    return decryptSecret(row.access_token_enc, encKey);
  }

  const refreshToken = decryptSecret(row.refresh_token_enc, encKey);
  const refreshed = await refreshStravaAccessToken(refreshToken);
  await saveStravaTokens({
    supabase,
    userId,
    tokenData: {
      ...refreshed,
      athlete: refreshed.athlete ?? { id: Number(row.external_user_id) || 0 },
    },
  });

  return refreshed.access_token;
}

function toNormalizedStravaActivity(act: StravaSummaryActivity) {
  return {
    provider: "strava" as const,
    externalId: String(act.id),
    startedAtIso: new Date(act.start_date).toISOString(),
    distanceM: Math.round(act.distance),
    movingTimeS: Math.round(act.moving_time),
    avgHr:
      typeof act.average_heartrate === "number"
        ? Math.round(act.average_heartrate)
        : null,
    elevationM:
      typeof act.total_elevation_gain === "number"
        ? Math.round(act.total_elevation_gain * 10) / 10
        : null,
    aerobicDecouplingPct: null,
    isRunSport: isStravaRunSport(act),
    summaryMeta: {
      sport_type: act.sport_type ?? act.type ?? "Run",
      strava_compliance: "no_llm_processing",
    },
  };
}

export async function backfillStrava8Weeks(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  nowMs?: number;
}): Promise<{ importedCount: number; matchedCount: number }> {
  const nowMs = options.nowMs ?? Date.now();
  const afterEpochS = Math.floor((nowMs - BACKFILL_DAYS * 86_400_000) / 1000);
  const accessToken = await getValidStravaAccessToken({
    supabase: options.supabase,
    userId: options.userId,
    nowMs,
  });

  let importedCount = 0;
  let matchedCount = 0;

  for (let page = 1; page <= 3; page++) {
    const batch = await fetchStravaActivitiesAfter({
      accessToken,
      afterEpochS,
      page,
      perPage: 50,
    });

    if (batch.length === 0) break;

    for (const act of batch) {
      if (!isStravaRunSport(act)) continue;
      const result = await upsertActivityAndMatch({
        supabase: options.supabase,
        userId: options.userId,
        activity: toNormalizedStravaActivity(act),
      });
      importedCount += 1;
      if (result.matchedSessionId) {
        matchedCount += 1;
      }
    }

    if (batch.length < 50) break;
  }

  return { importedCount, matchedCount };
}

export async function disconnectStravaIntegration(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<void> {
  const { supabase, userId } = options;
  const { data: row } = await supabase
    .from("integrations")
    .select("access_token_enc")
    .eq("user_id", userId)
    .eq("provider", "strava")
    .maybeSingle();

  if (row?.access_token_enc) {
    try {
      const accessToken = decryptSecret(
        row.access_token_enc,
        getServerTokenEncryptionKey(),
      );
      await deauthorizeStravaToken(accessToken);
    } catch {
      // Proceed to remove local integration row cleanly
    }
  }

  await supabase
    .from("integrations")
    .delete()
    .eq("user_id", userId)
    .eq("provider", "strava");
}

export async function processStravaWebhookEvent(
  event: StravaWebhookEvent,
): Promise<{ status: string }> {
  const admin = createAdminClient();
  const ownerId = String(event.owner_id);

  const { data: integration } = await admin
    .from("integrations")
    .select("user_id, status")
    .eq("provider", "strava")
    .eq("external_user_id", ownerId)
    .maybeSingle();

  if (!integration || integration.status !== "active") {
    return { status: "ignored_unknown_athlete" };
  }

  const userId = integration.user_id;

  // Handle athlete deauthorization per Strava API Agreement
  if (
    event.object_type === "athlete" &&
    event.updates &&
    String(event.updates.authorized) === "false"
  ) {
    await admin
      .from("integrations")
      .update({ status: "revoked" })
      .eq("user_id", userId)
      .eq("provider", "strava");
    return { status: "athlete_revoked" };
  }

  if (event.object_type !== "activity") {
    return { status: "ignored_non_activity" };
  }

  if (event.aspect_type === "delete") {
    await admin
      .from("activities")
      .delete()
      .eq("user_id", userId)
      .eq("provider", "strava")
      .eq("external_id", String(event.object_id));
    return { status: "activity_deleted" };
  }

  const accessToken = await getValidStravaAccessToken({
    supabase: admin,
    userId,
  });
  const detail = await fetchStravaActivityById({
    accessToken,
    activityId: event.object_id,
  });

  if (!isStravaRunSport(detail)) {
    return { status: "ignored_non_run" };
  }

  await upsertActivityAndMatch({
    supabase: admin,
    userId,
    activity: toNormalizedStravaActivity(detail),
  });

  await evaluateAndApplyAdaptation({
    supabase: admin,
    userId,
  }).catch(() => {});

  return { status: "activity_synced" };
}
