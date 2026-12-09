import { sendNotification, setVapidDetails } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/db/database.types";

export const pushSubscriptionPayloadSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256),
  }),
  reminderHour: z.number().int().min(0).max(23).optional(),
});

export interface VapidConfig {
  configured: boolean;
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function getVapidConfig(): VapidConfig {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
  const subject =
    (process.env.VAPID_SUBJECT ?? "mailto:coach@cadenza.run").trim() ||
    "mailto:coach@cadenza.run";

  return {
    configured: publicKey.length >= 20 && privateKey.length >= 20,
    publicKey,
    privateKey,
    subject,
  };
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
}

/**
 * Dispatches Web Push reminders to all enabled subscriptions for a user,
 * automatically pruning expired 404/410 endpoints.
 */
export async function sendWebPushToUser(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  payload: PushNotificationPayload;
}): Promise<{ sent: number; failed: number; pruned: number }> {
  const vapid = getVapidConfig();
  if (!vapid.configured) {
    throw new Error("Kunci VAPID Web Push belum dikonfigurasi di server.");
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const { data: subs } = await options.supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, enabled")
    .eq("user_id", options.userId)
    .eq("enabled", true);

  if (!subs || subs.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }

  let sent = 0;
  let failed = 0;
  let pruned = 0;
  const serialized = JSON.stringify({
    title: options.payload.title,
    body: options.payload.body,
    url: options.payload.url ?? "/today",
  });

  for (const sub of subs) {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        serialized,
        { TTL: 3600 },
      );
      sent += 1;
    } catch (err) {
      const statusCode =
        err && typeof err === "object" && "statusCode" in err
          ? Number((err as { statusCode: unknown }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await options.supabase
          .from("push_subscriptions")
          .delete()
          .eq("id", sub.id)
          .eq("user_id", options.userId);
        pruned += 1;
      } else {
        failed += 1;
      }
    }
  }

  return { sent, failed, pruned };
}
