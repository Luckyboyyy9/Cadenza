import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { buildPlanIcsCalendar } from "@/lib/training/ics";
import { fetchActivePlanBundle } from "@/services/plan-view.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Masuk dulu untuk mengunduh jadwal kalender." },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const bundle = await fetchActivePlanBundle(supabase, user.id);

  if (!bundle) {
    return NextResponse.json(
      { error: "Belum ada rencana latihan aktif." },
      { status: 404 },
    );
  }

  const icsBody = buildPlanIcsCalendar({
    sessions: bundle.sessions,
    calendarName: "Cadenza — Jadwal Lari",
    generatedAtIso: new Date().toISOString(),
  });

  return new NextResponse(icsBody, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cadenza-jadwal-lari.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
