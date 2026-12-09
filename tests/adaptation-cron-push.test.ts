import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { GET as cronGet } from "@/app/api/cron/daily-adapt/route";
import { pushSubscriptionPayloadSchema } from "@/lib/push/web-push";

describe("Phase 5 Cron Auth & Web Push Contracts", () => {
  it("rejects unauthorized cron invocation with HTTP 401", async () => {
    const previous = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "super-secret-cron-token-123456";

    try {
      const noAuthReq = new Request("http://localhost/api/cron/daily-adapt");
      const resNoAuth = await cronGet(noAuthReq);
      expect(resNoAuth.status).toBe(401);

      const badAuthReq = new Request("http://localhost/api/cron/daily-adapt", {
        headers: { Authorization: "Bearer wrong-secret" },
      });
      const resBadAuth = await cronGet(badAuthReq);
      expect(resBadAuth.status).toBe(401);
    } finally {
      process.env.CRON_SECRET = previous;
    }
  });

  it("validates Web Push subscription payloads strictly via Zod", () => {
    const valid = pushSubscriptionPayloadSchema.safeParse({
      endpoint: "https://fcm.googleapis.com/fcm/send/example-endpoint",
      keys: {
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg",
        auth: "tBHItJI5svbpez7KI4CCXg",
      },
      reminderHour: 6,
    });
    expect(valid.success).toBe(true);

    const invalid = pushSubscriptionPayloadSchema.safeParse({
      endpoint: "not-a-url",
      keys: { p256dh: "short", auth: "x" },
      reminderHour: 29,
    });
    expect(invalid.success).toBe(false);
  });

  it("enforces RLS isolation on push_subscriptions table", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || !serviceKey) return;

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const emailA = `qa.push.a.${Date.now()}@cadenza.test`;
    const emailB = `qa.push.b.${Date.now()}@cadenza.test`;
    const { data: uA } = await admin.auth.admin.createUser({
      email: emailA,
      password: "Password!23456",
      email_confirm: true,
    });
    const { data: uB } = await admin.auth.admin.createUser({
      email: emailB,
      password: "Password!23456",
      email_confirm: true,
    });

    const uidA = uA.user!.id;
    const uidB = uB.user!.id;

    try {
      await admin.from("push_subscriptions").insert({
        user_id: uidA,
        endpoint: `https://push.example.test/${uidA}`,
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg",
        auth: "tBHItJI5svbpez7KI4CCXg",
        reminder_hour: 6,
        enabled: true,
      });

      const clientB = createClient(url, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await clientB.auth.signInWithPassword({
        email: emailB,
        password: "Password!23456",
      });

      const { data: crossRows } = await clientB
        .from("push_subscriptions")
        .select("*")
        .eq("user_id", uidA);

      expect(crossRows).toEqual([]);
    } finally {
      await admin.auth.admin.deleteUser(uidA).catch(() => {});
      await admin.auth.admin.deleteUser(uidB).catch(() => {});
    }
  });
});
