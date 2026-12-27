import type { SupabaseClient } from "@supabase/supabase-js";
import {
  decryptSecret,
  encryptSecret,
  getServerTokenEncryptionKey,
} from "@/lib/auth/token-crypto";
import type { Database } from "@/lib/db/database.types";
import {
  fetchFitbitRunningActivities,
  refreshFitbitAccessToken,
  revokeFitbitToken,
  type FitbitTokenResponse,
} from "@/lib/integrations/fitbit/client";
import { addDaysIso } from "@/lib/training/date";
import {
  notifyNewActivityReceived,
  upsertActivitiesBatch,
} from "@/services/activity-import.service";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";

export async function saveFitbitIntegrationTokens(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  tokenData: FitbitTokenResponse;
}): Promise<void> {
  const secretKey = getServerTokenEncryptionKey();
  const expiresAtIso = new Date(
    Date.now() + options.tokenData.expires_in * 1000,
  ).toISOString();

  const { error } = await options.supabase.from("integrations").upsert(
    {
      user_id: options.userId,
      provider: "fitbit",
      external_user_id: options.tokenData.user_id,
      access_token_enc: encryptSecret(
        options.tokenData.access_token,
        secretKey,
      ),
      refresh_token_enc: encryptSecret(
        options.tokenData.refresh_token,
        secretKey,
      ),
      expires_at: expiresAtIso,
      scope: options.tokenData.scope ?? "activity heartrate",
      status: "active",
      last_sync_error: null,
    },
    { onConflict: "user_id,provider" },
  );

  if (error) {
    throw new Error("Gagal menyimpan kredensial Fitbit secara terenkripsi.");
  }
}

export async function syncFitbitActivities(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{
  importedCount: number;
  matchedCount: number;
}> {
  const { data: integration } = await options.supabase
    .from("integrations")
    .select("*")
    .eq("user_id", options.userId)
    .eq("provider", "fitbit")
    .eq("status", "active")
    .maybeSingle();

  if (!integration) {
    throw new Error("Akun Fitbit belum terhubung.");
  }

  const secretKey = getServerTokenEncryptionKey();
  let accessToken = decryptSecret(integration.access_token_enc, secretKey);
  const refreshToken = decryptSecret(integration.refresh_token_enc, secretKey);
  const expiresMs = new Date(integration.expires_at).getTime();

  try {
    if (!Number.isFinite(expiresMs) || expiresMs - Date.now() < 120_000) {
      const refreshed = await refreshFitbitAccessToken(refreshToken);
      accessToken = refreshed.access_token;
      await saveFitbitIntegrationTokens({
        supabase: options.supabase,
        userId: options.userId,
        tokenData: refreshed,
      });
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const afterDateIso = addDaysIso(todayIso, -30);

    const normalizedRuns = await fetchFitbitRunningActivities({
      accessToken,
      afterDateIso,
    });

    const results = await upsertActivitiesBatch({
      supabase: options.supabase,
      userId: options.userId,
      activities: normalizedRuns,
    });

    const newlyImported = results.filter((r) => r.isNewActivity);
    const matchedCount = results.filter((r) => r.matchedSessionId).length;

    if (newlyImported.length > 0) {
      await evaluateAndApplyAdaptation({
        supabase: options.supabase,
        userId: options.userId,
      }).catch(() => {});

      const latest = newlyImported[0];
      if (latest) {
        await notifyNewActivityReceived({
          supabase: options.supabase,
          userId: options.userId,
          result: latest,
        }).catch(() => {});
      }
    }

    await options.supabase
      .from("integrations")
      .update({
        last_synced_at: new Date().toISOString(),
        last_sync_error: null,
      })
      .eq("id", integration.id)
      .eq("user_id", options.userId);

    return {
      importedCount: newlyImported.length,
      matchedCount,
    };
  } catch (err: unknown) {
    const safeMsg =
      err instanceof Error ? err.message : "Sinkronisasi Fitbit gagal.";
    await options.supabase
      .from("integrations")
      .update({
        last_sync_error: safeMsg.slice(0, 220),
      })
      .eq("id", integration.id)
      .eq("user_id", options.userId);
    throw new Error(safeMsg);
  }
}

/**
 * Disconnects Fitbit and revokes token upstream while preserving historical
 * imported activities (PRD FR-66 acceptance criterion 5).
 */
export async function disconnectFitbitIntegration(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<void> {
  const { data: integration } = await options.supabase
    .from("integrations")
    .select("access_token_enc")
    .eq("user_id", options.userId)
    .eq("provider", "fitbit")
    .maybeSingle();

  if (integration?.access_token_enc) {
    try {
      const accessToken = decryptSecret(
        integration.access_token_enc,
        getServerTokenEncryptionKey(),
      );
      await revokeFitbitToken(accessToken);
    } catch {
      // Best-effort revocation
    }
  }

  await options.supabase
    .from("integrations")
    .delete()
    .eq("user_id", options.userId)
    .eq("provider", "fitbit");
}
