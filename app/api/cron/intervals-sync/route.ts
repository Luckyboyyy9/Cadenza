import { NextResponse } from "next/server";
import { timingSafeEqualStrings } from "@/lib/auth/token-crypto";
import { createAdminClient } from "@/lib/db/admin";
import { syncIntervalsRecentActivities } from "@/services/intervals-sync.service";

function isAuthorizedCronRequest(request: Request): boolean {
  const expected = (process.env.CRON_SECRET ?? "").trim();
  if (expected.length < 16) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  return timingSafeEqualStrings(match[1].trim(), expected);
}

/**
 * Dedicated lightweight background poller for active Intervals.icu accounts.
 * When new running activities appear, syncs them, runs plan adaptation, and dispatches
 * Web Push pop-up notifications before the runner opens the app.
 */
async function handleIntervalsCron(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: "Token cron tidak sah." },
      { status: 401 },
    );
  }

  const admin = createAdminClient();
  const { data: activeRows, error } = await admin
    .from("integrations")
    .select("user_id")
    .eq("provider", "intervals_icu")
    .eq("status", "active");

  if (error) {
    return NextResponse.json(
      { error: "Gagal membaca daftar integrasi aktif." },
      { status: 500 },
    );
  }

  const userIds = Array.from(new Set((activeRows ?? []).map((r) => r.user_id)));
  let syncedUsers = 0;
  let newActivitiesTotal = 0;
  let failures = 0;

  for (const userId of userIds) {
    try {
      const res = await syncIntervalsRecentActivities({
        supabase: admin,
        userId,
        daysBack: 2,
        skipPushNotifications: false,
      });
      syncedUsers += 1;
      newActivitiesTotal += res.newlyImportedCount;
    } catch {
      failures += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    syncedUsers,
    newActivitiesTotal,
    failures,
  });
}

export async function GET(request: Request) {
  return handleIntervalsCron(request);
}

export async function POST(request: Request) {
  return handleIntervalsCron(request);
}
