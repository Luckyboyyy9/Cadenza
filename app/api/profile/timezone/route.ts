import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";

const ALLOWED_TIMEZONES = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
] as const;

const timezoneSchema = z.object({
  timezone: z.enum(ALLOWED_TIMEZONES),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login berakhir. Silakan masuk ulang." },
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

  const parsed = timezoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pilih zona waktu Indonesia yang valid (WIB, WITA, atau WIT)." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ timezone: parsed.data.timezone })
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Gagal memperbarui zona waktu profil." },
      { status: 500 },
    );
  }

  revalidatePath("/today");
  revalidatePath("/plan");
  revalidatePath("/progress");
  revalidatePath("/profile");

  return NextResponse.json({
    ok: true,
    timezone: parsed.data.timezone,
  });
}
