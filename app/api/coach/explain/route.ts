import { NextResponse } from "next/server";
import { coachExplainRequestSchema } from "@/lib/coach/explain-schema";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { generateAndCacheSessionExplanation } from "@/services/coach.service";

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
    const parsed = coachExplainRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parameter penjelasan coach tidak valid." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const result = await generateAndCacheSessionExplanation({
      supabase,
      userId: user.id,
      sessionId: parsed.data.sessionId,
      forceRefresh: parsed.data.forceRefresh,
    });

    return NextResponse.json({
      ok: true,
      sessionId: parsed.data.sessionId,
      cached: result.cached,
      source: result.source,
      explanation: result.explanation,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyusun penjelasan coach.",
      },
      { status: 500 },
    );
  }
}
