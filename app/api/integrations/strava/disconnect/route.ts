import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { disconnectStravaIntegration } from "@/services/strava-sync.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  await disconnectStravaIntegration({
    supabase,
    userId: user.id,
  });

  return NextResponse.json({ ok: true });
}
