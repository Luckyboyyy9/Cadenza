import { z } from "zod";

export const stravaTokenResponseSchema = z.object({
  token_type: z.string().optional(),
  expires_at: z.number().int(),
  expires_in: z.number().int().optional(),
  refresh_token: z.string().min(1),
  access_token: z.string().min(1),
  athlete: z
    .object({
      id: z.number().int(),
    })
    .optional(),
});

export type StravaTokenResponse = z.infer<typeof stravaTokenResponseSchema>;

export const stravaSummaryActivitySchema = z.object({
  id: z.number().int(),
  name: z.string().optional(),
  sport_type: z.string().optional(),
  type: z.string().optional(),
  start_date: z.string(),
  distance: z.number().nonnegative(),
  moving_time: z.number().nonnegative(),
  elapsed_time: z.number().nonnegative().optional(),
  total_elevation_gain: z.number().optional(),
  average_heartrate: z.number().optional(),
  has_heartrate: z.boolean().optional(),
});

export type StravaSummaryActivity = z.infer<typeof stravaSummaryActivitySchema>;

export const stravaWebhookEventSchema = z.object({
  object_type: z.enum(["activity", "athlete"]),
  object_id: z.number().int(),
  aspect_type: z.enum(["create", "update", "delete"]),
  owner_id: z.number().int(),
  subscription_id: z.number().int().optional(),
  event_time: z.number().int().optional(),
  updates: z.record(z.string(), z.unknown()).optional(),
});

export type StravaWebhookEvent = z.infer<typeof stravaWebhookEventSchema>;

export function getStravaConfig(): {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  verifyToken: string;
} {
  const clientId = process.env.STRAVA_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.STRAVA_CLIENT_SECRET?.trim() ?? "";
  const verifyToken = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN?.trim() ?? "";

  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    verifyToken,
  };
}

export function isStravaRunSport(activity: StravaSummaryActivity): boolean {
  const sport = (activity.sport_type ?? activity.type ?? "").toLowerCase();
  return (
    sport === "run" ||
    sport === "trailrun" ||
    sport === "virtualrun" ||
    sport === "treadmill"
  );
}

export function buildStravaAuthorizeUrl(options: {
  redirectUri: string;
  state: string;
}): string {
  const { configured, clientId } = getStravaConfig();
  if (!configured) {
    throw new Error(
      "Kredensial STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET belum dikonfigurasi.",
    );
  }

  const url = new URL("https://www.strava.com/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", "read,activity:read_all");
  url.searchParams.set("state", options.state);
  return url.toString();
}

export async function exchangeStravaCode(
  code: string,
): Promise<StravaTokenResponse> {
  const { configured, clientId, clientSecret } = getStravaConfig();
  if (!configured) {
    throw new Error("Kredensial Strava belum dikonfigurasi di server.");
  }

  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    throw new Error("Gagal menukar kode otorisasi Strava.");
  }

  return stravaTokenResponseSchema.parse(await res.json());
}

export async function refreshStravaAccessToken(
  refreshToken: string,
): Promise<StravaTokenResponse> {
  const { configured, clientId, clientSecret } = getStravaConfig();
  if (!configured) {
    throw new Error("Kredensial Strava belum dikonfigurasi di server.");
  }

  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    throw new Error("Gagal memperbarui token akses Strava.");
  }

  return stravaTokenResponseSchema.parse(await res.json());
}

export async function deauthorizeStravaToken(
  accessToken: string,
): Promise<void> {
  try {
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Best-effort revocation against Strava upstream
  }
}

export async function fetchStravaActivitiesAfter(options: {
  accessToken: string;
  afterEpochS: number;
  page?: number;
  perPage?: number;
}): Promise<StravaSummaryActivity[]> {
  const url = new URL("https://www.strava.com/api/v3/athlete/activities");
  url.searchParams.set("after", String(Math.floor(options.afterEpochS)));
  url.searchParams.set("page", String(options.page ?? 1));
  url.searchParams.set("per_page", String(options.perPage ?? 50));

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error("Gagal mengambil daftar aktivitas dari Strava.");
  }

  return z.array(stravaSummaryActivitySchema).parse(await res.json());
}

export async function fetchStravaActivityById(options: {
  accessToken: string;
  activityId: number;
}): Promise<StravaSummaryActivity> {
  const res = await fetch(
    `https://www.strava.com/api/v3/activities/${options.activityId}`,
    {
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
      },
    },
  );

  if (!res.ok) {
    throw new Error("Gagal mengambil detail aktivitas dari Strava.");
  }

  return stravaSummaryActivitySchema.parse(await res.json());
}
