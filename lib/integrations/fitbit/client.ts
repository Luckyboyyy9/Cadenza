import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { NormalizedActivityInput } from "@/services/activity-import.service";

export const fitbitTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1),
  token_type: z.string().optional(),
  user_id: z.string().min(1),
  scope: z.string().optional(),
});

export type FitbitTokenResponse = z.infer<typeof fitbitTokenResponseSchema>;

export const fitbitActivityLogSchema = z.object({
  logId: z.union([z.number().int(), z.string().min(1)]),
  activityName: z.string().optional(),
  activityTypeId: z.number().int().optional(),
  startTime: z.string().min(10),
  distance: z.number().nonnegative().optional(), // km by default in Fitbit Web API unless Accept-Language changes units
  distanceUnit: z.string().optional(),
  activeDuration: z.number().nonnegative().optional(), // milliseconds
  duration: z.number().nonnegative().optional(), // milliseconds
  averageHeartRate: z.number().nonnegative().optional(),
  elevationGain: z.number().optional(),
});

export const fitbitActivitiesListSchema = z.object({
  activities: z.array(fitbitActivityLogSchema).default([]),
});

export function getFitbitConfig(): {
  configured: boolean;
  featureEnabled: boolean;
  clientId: string;
  clientSecret: string;
} {
  const featureEnabled =
    (process.env.ENABLE_FITBIT_INTEGRATION ?? "").trim().toLowerCase() ===
    "true";
  const clientId = (process.env.FITBIT_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.FITBIT_CLIENT_SECRET ?? "").trim();

  return {
    configured: featureEnabled && Boolean(clientId && clientSecret),
    featureEnabled,
    clientId,
    clientSecret,
  };
}

export function generateFitbitPkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildFitbitAuthorizeUrl(options: {
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const { configured, clientId } = getFitbitConfig();
  if (!configured) {
    throw new Error(
      "Integrasi Fitbit resmi belum diaktifkan di konfigurasi server.",
    );
  }

  const url = new URL("https://www.fitbit.com/oauth2/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("scope", "activity heartrate");
  url.searchParams.set("code_challenge", options.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", options.state);
  return url.toString();
}

export async function exchangeFitbitCode(options: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<FitbitTokenResponse> {
  const { configured, clientId, clientSecret } = getFitbitConfig();
  if (!configured) {
    throw new Error("Kredensial Fitbit belum dikonfigurasi di server.");
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
    "base64",
  );

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "authorization_code",
    redirect_uri: options.redirectUri,
    code: options.code,
    code_verifier: options.codeVerifier,
  });

  const res = await fetch("https://api.fitbit.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    signal: AbortSignal.timeout(10_000),
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error("Gagal menukar kode otorisasi Fitbit.");
  }

  return fitbitTokenResponseSchema.parse(await res.json());
}

export async function refreshFitbitAccessToken(
  refreshToken: string,
): Promise<FitbitTokenResponse> {
  const { configured, clientId, clientSecret } = getFitbitConfig();
  if (!configured) {
    throw new Error("Kredensial Fitbit belum dikonfigurasi di server.");
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
    "base64",
  );

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const res = await fetch("https://api.fitbit.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    signal: AbortSignal.timeout(10_000),
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error("Gagal memperbarui token akses Fitbit.");
  }

  return fitbitTokenResponseSchema.parse(await res.json());
}

export async function revokeFitbitToken(accessToken: string): Promise<void> {
  const { configured, clientId, clientSecret } = getFitbitConfig();
  if (!configured) return;

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
    "base64",
  );
  try {
    await fetch("https://api.fitbit.com/oauth2/revoke", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      signal: AbortSignal.timeout(6_000),
      body: new URLSearchParams({ token: accessToken }).toString(),
    });
  } catch {
    // Best-effort upstream revocation
  }
}

export function isFitbitRunActivity(
  act: z.infer<typeof fitbitActivityLogSchema>,
): boolean {
  if (act.activityTypeId === 90009) return true; // Fitbit official Run ID
  const name = (act.activityName ?? "").toLowerCase();
  return (
    name.includes("run") || name.includes("lari") || name.includes("treadmill")
  );
}

/**
 * Normalizes a Fitbit Web API activity entry into Cadenza's idempotent activity model
 * without storing GPS coordinates or raw route traces.
 */
export function normalizeFitbitRunActivity(
  raw: z.infer<typeof fitbitActivityLogSchema>,
): NormalizedActivityInput | null {
  if (!isFitbitRunActivity(raw)) return null;

  const durationMs = raw.activeDuration ?? raw.duration ?? 0;
  const movingTimeS = Math.max(1, Math.round(durationMs / 1000));

  let distanceM = 0;
  if (typeof raw.distance === "number" && Number.isFinite(raw.distance)) {
    const unit = (raw.distanceUnit ?? "Kilometer").toLowerCase();
    distanceM = unit.includes("mile")
      ? Math.round(raw.distance * 1609.34)
      : Math.round(raw.distance * 1000);
  }
  if (distanceM <= 0) return null;

  const avgHr =
    typeof raw.averageHeartRate === "number" &&
    raw.averageHeartRate >= 35 &&
    raw.averageHeartRate <= 220
      ? Math.round(raw.averageHeartRate)
      : null;

  const elevationM =
    typeof raw.elevationGain === "number" && Number.isFinite(raw.elevationGain)
      ? Math.round(raw.elevationGain)
      : null;

  const parsedDate = new Date(raw.startTime);
  if (Number.isNaN(parsedDate.getTime())) return null;

  return {
    provider: "fitbit",
    externalId: String(raw.logId),
    startedAtIso: parsedDate.toISOString(),
    distanceM,
    movingTimeS,
    avgHr,
    elevationM,
    aerobicDecouplingPct: null,
    isRunSport: true,
    summaryMeta: {
      activityName: raw.activityName ?? "Run",
      sourceApi: "fitbit_web_api_v1",
    },
  };
}

export async function fetchFitbitRunningActivities(options: {
  accessToken: string;
  afterDateIso: string;
}): Promise<NormalizedActivityInput[]> {
  const url = new URL("https://api.fitbit.com/1/user/-/activities/list.json");
  url.searchParams.set("afterDate", options.afterDateIso);
  url.searchParams.set("sort", "desc");
  url.searchParams.set("limit", "30");
  url.searchParams.set("offset", "0");

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
      "Accept-Language": "en_US", // Ensures metric kilometer distance units from Fitbit
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error("Gagal mengambil daftar aktivitas dari Fitbit.");
  }

  const parsed = fitbitActivitiesListSchema.parse(await res.json());
  return parsed.activities
    .map(normalizeFitbitRunActivity)
    .filter((item): item is NormalizedActivityInput => item !== null);
}
