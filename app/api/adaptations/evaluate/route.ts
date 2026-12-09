import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";

export async function POST() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const supabase = await createClient();
    const result = await evaluateAndApplyAdaptation({
      supabase,
      userId: user.id,
    });

    return NextResponse.json({
      ok: true,
      adapted: result.adapted,
      adaptationId: result.adaptationId,
      reason: result.reason,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengevaluasi adaptasi rencana.",
      },
      { status: 500 },
    );
  }
}
