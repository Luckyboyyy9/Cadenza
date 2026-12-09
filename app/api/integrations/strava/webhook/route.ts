import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqualStrings } from "@/lib/auth/token-crypto";
import {
  getStravaConfig,
  stravaWebhookEventSchema,
} from "@/lib/integrations/strava/client";
import { processStravaWebhookEvent } from "@/services/strava-sync.service";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const mode = searchParams.get("hub.mode");
  const verifyToken = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const config = getStravaConfig();
  if (
    !config.verifyToken ||
    mode !== "subscribe" ||
    !verifyToken ||
    !challenge ||
    !timingSafeEqualStrings(verifyToken, config.verifyToken)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ "hub.challenge": challenge });
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = stravaWebhookEventSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Strava webhook payload" },
      { status: 400 },
    );
  }

  try {
    const result = await processStravaWebhookEvent(parsed.data);
    return NextResponse.json({ ok: true, status: result.status });
  } catch {
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 },
    );
  }
}
