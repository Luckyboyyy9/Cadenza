import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  getVapidConfig,
  pushSubscriptionPayloadSchema,
} from "@/lib/push/web-push";

const patchSchema = z.object({
  endpoint: z.string().url().max(2048),
  reminderHour: z.number().int().min(0).max(23).optional(),
  enabled: z.boolean().optional(),
});

const deleteSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("push_subscriptions")
    .select("endpoint, reminder_hour, enabled")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  const vapid = getVapidConfig();

  return NextResponse.json({
    ok: true,
    vapidConfigured: vapid.configured,
    vapidPublicKey: vapid.configured ? vapid.publicKey : null,
    subscriptions: data ?? [],
  });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();
    const parsed = pushSubscriptionPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data langganan notifikasi tidak valid." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const userAgent = request.headers.get("user-agent")?.slice(0, 180) ?? null;

    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        user_id: user.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        user_agent: userAgent,
        reminder_hour: parsed.data.reminderHour ?? 6,
        enabled: true,
      },
      { onConflict: "user_id,endpoint" },
    );

    if (error) {
      return NextResponse.json(
        { error: "Gagal menyimpan langganan notifikasi." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses langganan notifikasi." },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Pembaruan preferensi notifikasi tidak valid." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("push_subscriptions")
      .update({
        ...(parsed.data.reminderHour !== undefined
          ? { reminder_hour: parsed.data.reminderHour }
          : {}),
        ...(parsed.data.enabled !== undefined
          ? { enabled: parsed.data.enabled }
          : {}),
      })
      .eq("user_id", user.id)
      .eq("endpoint", parsed.data.endpoint);

    if (error) {
      return NextResponse.json(
        { error: "Gagal menyimpan jam pengingat." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui preferensi notifikasi." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();
    const parsed = deleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Endpoint notifikasi tidak valid." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("endpoint", parsed.data.endpoint);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal menonaktifkan langganan notifikasi." },
      { status: 400 },
    );
  }
}
