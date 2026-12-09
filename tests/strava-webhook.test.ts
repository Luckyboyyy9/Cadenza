import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  GET as webhookGet,
  POST as webhookPost,
} from "@/app/api/integrations/strava/webhook/route";

describe("Strava webhook verification & payload validation", () => {
  it("validates hub.verify_token on GET subscription challenge", async () => {
    const prev = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN;
    process.env.STRAVA_WEBHOOK_VERIFY_TOKEN = "cadenza_verify_secret_123";

    const validReq = new NextRequest(
      "http://localhost:3100/api/integrations/strava/webhook?hub.mode=subscribe&hub.verify_token=cadenza_verify_secret_123&hub.challenge=ch_abc123",
    );
    const validRes = await webhookGet(validReq);
    expect(validRes.status).toBe(200);
    expect(await validRes.json()).toEqual({ "hub.challenge": "ch_abc123" });

    const badReq = new NextRequest(
      "http://localhost:3100/api/integrations/strava/webhook?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=ch_abc123",
    );
    const badRes = await webhookGet(badReq);
    expect(badRes.status).toBe(403);

    process.env.STRAVA_WEBHOOK_VERIFY_TOKEN = prev;
  });

  it("rejects malformed webhook event JSON payloads with 400", async () => {
    const badReq = new Request(
      "http://localhost:3100/api/integrations/strava/webhook",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ object_type: "invalid_type" }),
      },
    );
    const res = await webhookPost(badReq);
    expect(res.status).toBe(400);
  });
});
