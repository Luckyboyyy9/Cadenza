import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  buildZwoXml,
  encodeWorkoutFitBuffer,
} from "@/lib/integrations/workouts/workout-exporter";
import { parseSessionSteps } from "@/services/plan-view.service";
import type { SessionType } from "@/types/training";

function slugifyFilename(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const { id } = await context.params;
  const format =
    new URL(request.url).searchParams.get("format")?.toLowerCase() === "zwo"
      ? "zwo"
      : "fit";

  const supabase = await createClient();
  const { data: sessionRow } = await supabase
    .from("sessions")
    .select(
      "id, date, type, title, purpose, planned_distance_m, planned_duration_s, target_pace_low_s, target_pace_high_s, target_rpe, structure",
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!sessionRow) {
    return NextResponse.json(
      { error: "Sesi latihan tidak ditemukan." },
      { status: 404 },
    );
  }

  const exportable = {
    id: sessionRow.id,
    date: sessionRow.date,
    type: sessionRow.type as SessionType,
    title: sessionRow.title,
    purpose: sessionRow.purpose ?? "",
    plannedDistanceM: sessionRow.planned_distance_m,
    plannedDurationS: sessionRow.planned_duration_s,
    targetPaceLowS: sessionRow.target_pace_low_s,
    targetPaceHighS: sessionRow.target_pace_high_s,
    targetRpe: sessionRow.target_rpe,
    structure: parseSessionSteps(sessionRow.structure),
  };

  const baseName = `cadenza-${sessionRow.date}-${slugifyFilename(sessionRow.title) || "workout"}`;

  if (format === "zwo") {
    const xml = buildZwoXml(exportable);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.zwo"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const fitBytes = encodeWorkoutFitBuffer(exportable);
  return new NextResponse(Buffer.from(fitBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${baseName}.fit"`,
      "Cache-Control": "no-store",
    },
  });
}
