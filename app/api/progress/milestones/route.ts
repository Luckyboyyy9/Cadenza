import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";

const MILESTONE_CATEGORIES = [
  "first_run",
  "first_5k",
  "first_10k",
  "first_21k",
  "first_42k",
  "first_trail",
  "longest_run",
  "pb_5k",
  "pb_10k",
  "pb_21k",
  "consistency",
  "custom",
] as const;

const createOrUpsertMilestoneSchema = z.object({
  milestoneKey: z.string().trim().min(3).max(120).optional(),
  category: z.enum(MILESTONE_CATEGORIES).default("custom"),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional().nullable(),
  achievedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceActivityId: z.string().uuid().optional().nullable(),
  sourceType: z.enum(["watch", "manual"]).optional().default("manual"),
  isHidden: z.boolean().optional().default(false),
});

const patchMilestoneSchema = z.object({
  milestoneKey: z.string().trim().min(3).max(120),
  category: z.enum(MILESTONE_CATEGORIES).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  achievedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  sourceActivityId: z.string().uuid().optional().nullable(),
  sourceType: z.enum(["watch", "manual"]).optional(),
  isHidden: z.boolean().optional(),
});

const deleteMilestoneSchema = z.object({
  milestoneKey: z.string().trim().min(3).max(120),
});

async function assertOwnedActivityId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  activityId: string | null | undefined,
): Promise<boolean> {
  if (!activityId) return true;
  const { data } = await supabase
    .from("activities")
    .select("id")
    .eq("id", activityId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

/**
 * FR-65: Create a manual milestone or store a non-destructive correction/hide
 * record for an inferred milestone. Never modifies or deletes source activities.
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

  const parsed = createOrUpsertMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pencapaian belum lengkap atau tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (
    !(await assertOwnedActivityId(supabase, user.id, data.sourceActivityId))
  ) {
    return NextResponse.json(
      { error: "Aktivitas sumber tidak ditemukan." },
      { status: 404 },
    );
  }

  const milestoneKey =
    data.milestoneKey && data.milestoneKey.length >= 3
      ? data.milestoneKey
      : `custom:${crypto.randomUUID()}`;

  const { data: saved, error } = await supabase
    .from("personal_milestones")
    .upsert(
      {
        user_id: user.id,
        milestone_key: milestoneKey,
        category: data.category,
        title: data.title,
        description: data.description ?? null,
        achieved_date: data.achievedDate,
        source_activity_id: data.sourceActivityId ?? null,
        source_type: data.sourceType,
        is_hidden: data.isHidden,
      },
      { onConflict: "user_id,milestone_key" },
    )
    .select(
      "id, milestone_key, category, title, description, achieved_date, source_activity_id, source_type, is_hidden",
    )
    .single();

  if (error || !saved) {
    return NextResponse.json(
      { error: "Gagal menyimpan pencapaian pribadi." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, milestone: saved });
}

export async function PATCH(request: Request) {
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

  const parsed = patchMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pembaruan pencapaian tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (
    !(await assertOwnedActivityId(supabase, user.id, data.sourceActivityId))
  ) {
    return NextResponse.json(
      { error: "Aktivitas sumber tidak ditemukan." },
      { status: 404 },
    );
  }

  const { data: existing } = await supabase
    .from("personal_milestones")
    .select(
      "id, category, title, description, achieved_date, source_activity_id, source_type, is_hidden",
    )
    .eq("user_id", user.id)
    .eq("milestone_key", data.milestoneKey)
    .maybeSingle();

  if (!existing) {
    if (!data.title || !data.achievedDate) {
      return NextResponse.json(
        {
          error:
            "Judul dan tanggal wajib disertakan saat menyesuaikan pencapaian otomatis.",
        },
        { status: 400 },
      );
    }
    const { data: inserted, error: insertErr } = await supabase
      .from("personal_milestones")
      .insert({
        user_id: user.id,
        milestone_key: data.milestoneKey,
        category: data.category ?? "custom",
        title: data.title,
        description: data.description ?? null,
        achieved_date: data.achievedDate,
        source_activity_id: data.sourceActivityId ?? null,
        source_type: data.sourceType ?? "watch",
        is_hidden: data.isHidden ?? false,
      })
      .select(
        "id, milestone_key, category, title, description, achieved_date, source_activity_id, source_type, is_hidden",
      )
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: "Gagal memperbarui pencapaian." },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, milestone: inserted });
  }

  const { data: updated, error: updateErr } = await supabase
    .from("personal_milestones")
    .update({
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.achievedDate !== undefined
        ? { achieved_date: data.achievedDate }
        : {}),
      ...(data.sourceActivityId !== undefined
        ? { source_activity_id: data.sourceActivityId }
        : {}),
      ...(data.sourceType !== undefined
        ? { source_type: data.sourceType }
        : {}),
      ...(data.isHidden !== undefined ? { is_hidden: data.isHidden } : {}),
    })
    .eq("id", existing.id)
    .eq("user_id", user.id)
    .select(
      "id, milestone_key, category, title, description, achieved_date, source_activity_id, source_type, is_hidden",
    )
    .single();

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: "Gagal memperbarui pencapaian." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, milestone: updated });
}

export async function DELETE(request: Request) {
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

  const parsed = deleteMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Kunci pencapaian tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("personal_milestones")
    .delete()
    .eq("user_id", user.id)
    .eq("milestone_key", parsed.data.milestoneKey);

  if (error) {
    return NextResponse.json(
      { error: "Gagal menghapus atau mengembalikan pencapaian." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
