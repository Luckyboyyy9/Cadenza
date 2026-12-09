import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { undoAdaptation } from "@/services/adaptation.service";

const paramsSchema = z.object({
  id: z.string().uuid(),
});

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const rawParams = await context.params;
    const parsed = paramsSchema.safeParse(rawParams);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "ID adaptasi tidak valid." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    await undoAdaptation({
      supabase,
      userId: user.id,
      adaptationId: parsed.data.id,
    });

    return NextResponse.json({ ok: true, undoneId: parsed.data.id });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengurungkan adaptasi.",
      },
      { status: 400 },
    );
  }
}
