import { NextResponse } from "next/server";
import { coachChatRequestSchema } from "@/lib/coach/interactive-coach";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  clearCoachChatHistory,
  fetchCoachChatState,
  sendCoachChatTurn,
} from "@/services/coach-chat.service";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const rawSessionId = url.searchParams.get("sessionId");
  const sessionId =
    rawSessionId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      rawSessionId,
    )
      ? rawSessionId
      : null;

  try {
    const supabase = await createClient();
    const overview = await fetchCoachChatState({
      supabase,
      userId: user.id,
      sessionId,
    });
    return NextResponse.json({ ok: true, ...overview });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat riwayat percakapan Coach." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = coachChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pertanyaan harus antara 2 hingga 500 karakter." },
      { status: 400 },
    );
  }

  try {
    const supabase = await createClient();
    const result = await sendCoachChatTurn({
      supabase,
      userId: user.id,
      message: parsed.data.message,
      sessionId: parsed.data.sessionId ?? null,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses pertanyaan ke Coach." },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  try {
    const supabase = await createClient();
    const result = await clearCoachChatHistory({
      supabase,
      userId: user.id,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Gagal menghapus riwayat percakapan Coach." },
      { status: 500 },
    );
  }
}
