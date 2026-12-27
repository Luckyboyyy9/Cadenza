import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";

const toggleChecklistSchema = z.object({
  raceKey: z.string().trim().min(3).max(160),
  goalId: z.string().uuid().optional().nullable(),
  itemKey: z.string().trim().min(2).max(120),
  completed: z.boolean(),
});

/**
 * FR-63: Persists optional race-preparation checklist item completion.
 * Stored strictly separately from training sessions and logs so checklist
 * toggles never count as completed workouts.
 */
export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi berakhir. Silakan masuk kembali." },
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

  const parsed = toggleChecklistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data checklist persiapan lomba tidak valid." },
      { status: 400 },
    );
  }

  const { raceKey, goalId, itemKey, completed } = parsed.data;
  const supabase = await createClient();

  if (goalId) {
    const { data: ownedGoal } = await supabase
      .from("goals")
      .select("id")
      .eq("id", goalId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!ownedGoal) {
      return NextResponse.json(
        { error: "Target lomba tidak ditemukan." },
        { status: 404 },
      );
    }
  }

  const { data: saved, error } = await supabase
    .from("race_prep_checklists")
    .upsert(
      {
        user_id: user.id,
        goal_id: goalId ?? null,
        race_key: raceKey,
        item_key: itemKey,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,race_key,item_key" },
    )
    .select("race_key, item_key, completed, completed_at")
    .single();

  if (error || !saved) {
    return NextResponse.json(
      { error: "Gagal menyimpan status checklist lomba." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, item: saved });
}
