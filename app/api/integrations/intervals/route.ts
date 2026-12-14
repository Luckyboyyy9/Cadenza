import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  connectIntervalsIcu,
  disconnectIntervalsIcu,
  syncIntervalsRecentActivities,
} from "@/services/intervals-sync.service";

const connectSchema = z.object({
  apiKey: z.string().trim().min(6, "API Key minimal 6 karakter").max(200),
  athleteId: z.string().trim().max(32).optional().nullable(),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = connectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  try {
    const summary = await connectIntervalsIcu({
      supabase,
      userId: user.id,
      apiKey: parsed.data.apiKey,
      athleteId: parsed.data.athleteId,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghubungkan Intervals.icu.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const mode = request.nextUrl.searchParams.get("mode");
  const supabase = await createClient();
  try {
    const summary = await syncIntervalsRecentActivities({
      supabase,
      userId: user.id,
      ...(mode === "full" ? { daysBack: 1095 } : {}),
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyinkronkan Intervals.icu.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const supabase = await createClient();
  await disconnectIntervalsIcu({ supabase, userId: user.id });
  return NextResponse.json({ ok: true });
}
