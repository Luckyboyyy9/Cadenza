import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { fetchCurrentDomicileWeather } from "@/services/weather.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data: profileRow } = await supabase
    .from("profiles")
    .select("timezone, city_key")
    .eq("user_id", user.id)
    .maybeSingle();

  const weather = await fetchCurrentDomicileWeather(
    profileRow?.timezone ?? "Asia/Jakarta",
    profileRow?.city_key ?? null,
  );

  return NextResponse.json(
    { ok: true, weather },
    {
      headers: {
        "Cache-Control": "private, max-age=1800",
      },
    },
  );
}
