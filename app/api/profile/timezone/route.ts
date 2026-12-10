import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { findIndonesianCityByKey } from "@/lib/training/indonesia-cities";

const ALLOWED_TIMEZONES = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
] as const;

const domicileTimezoneSchema = z.object({
  timezone: z.enum(ALLOWED_TIMEZONES),
  cityKey: z.string().max(64).nullable().optional(),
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

  const parsed = domicileTimezoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Pilih kota domisili atau zona waktu Indonesia yang valid (WIB, WITA, atau WIT).",
      },
      { status: 400 },
    );
  }

  const requestedCityKey = parsed.data.cityKey ?? null;
  let effectiveTimezone: (typeof ALLOWED_TIMEZONES)[number] =
    parsed.data.timezone;
  let effectiveCityKey: string | null = null;

  if (requestedCityKey) {
    const city = findIndonesianCityByKey(requestedCityKey);
    if (!city) {
      return NextResponse.json(
        { error: "Kota domisili tidak ditemukan di daftar." },
        { status: 400 },
      );
    }
    effectiveCityKey = city.key;
    effectiveTimezone = city.timezone;
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      timezone: effectiveTimezone,
      city_key: effectiveCityKey,
    })
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Gagal memperbarui domisili dan zona waktu profil." },
      { status: 500 },
    );
  }

  revalidatePath("/today");
  revalidatePath("/plan");
  revalidatePath("/progress");
  revalidatePath("/profile");

  return NextResponse.json({
    ok: true,
    timezone: effectiveTimezone,
    cityKey: effectiveCityKey,
  });
}
