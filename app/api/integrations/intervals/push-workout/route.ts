import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { pushSessionWorkoutToIntervals } from "@/services/intervals-sync.service";

const pushSchema = z.object({
  sessionId: z.string().uuid("ID sesi tidak valid."),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = pushSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  try {
    const result = await pushSessionWorkoutToIntervals({
      supabase,
      userId: user.id,
      sessionId: parsed.data.sessionId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal mengirim workout ke jam tangan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
