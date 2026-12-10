import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  enrichMissingIntervalsTelemetry,
  maybeAutoSyncIntervalsOnVisit,
} from "@/services/intervals-sync.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const supabase = await createClient();
  const autoSync = await maybeAutoSyncIntervalsOnVisit({
    supabase,
    userId: user.id,
  });

  let telemetryUpdatedCount = 0;
  if (!autoSync.synced) {
    telemetryUpdatedCount = await enrichMissingIntervalsTelemetry({
      supabase,
      userId: user.id,
      maxActivities: 15,
    }).catch(() => 0);
  }

  if (autoSync.newlyImportedCount > 0 || telemetryUpdatedCount > 0) {
    revalidatePath("/today");
    revalidatePath("/plan");
    revalidatePath("/progress");
    revalidatePath("/profile");
  }

  return NextResponse.json({
    ok: true,
    ...autoSync,
    telemetryUpdatedCount,
  });
}
