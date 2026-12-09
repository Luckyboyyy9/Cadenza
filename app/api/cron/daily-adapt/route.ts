import { NextResponse } from "next/server";
import { timingSafeEqualStrings } from "@/lib/auth/token-crypto";
import { createAdminClient } from "@/lib/db/admin";
import { getVapidConfig, sendWebPushToUser } from "@/lib/push/web-push";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";
import { syncIntervalsRecentActivities } from "@/services/intervals-sync.service";

function isAuthorizedCronRequest(request: Request): boolean {
  const expected = (process.env.CRON_SECRET ?? "").trim();
  if (expected.length < 16) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  return timingSafeEqualStrings(match[1].trim(), expected);
}

function getLocalHourAndIso(timezone: string): {
  hour: number;
  dateIso: string;
} {
  const now = new Date();
  const dateIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
  }).format(now);
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    hour12: false,
  }).format(now);
  return {
    dateIso,
    hour: Number(hourStr) % 24,
  };
}

async function handleCron(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: "Token cron tidak sah." },
      { status: 401 },
    );
  }

  const admin = createAdminClient();
  const { data: activePlans, error } = await admin
    .from("plans")
    .select("user_id")
    .eq("status", "active");

  if (error) {
    return NextResponse.json(
      { error: "Gagal mengambil daftar rencana aktif." },
      { status: 500 },
    );
  }

  const uniqueUserIds = Array.from(
    new Set((activePlans ?? []).map((p) => p.user_id)),
  );
  const vapid = getVapidConfig();

  let evaluatedCount = 0;
  let adaptedCount = 0;
  let intervalsSyncedUsers = 0;
  let remindersSent = 0;
  let failedCount = 0;

  const { data: activeIntervals } = await admin
    .from("integrations")
    .select("user_id")
    .eq("provider", "intervals_icu")
    .eq("status", "active");

  const intervalsUserSet = new Set(
    (activeIntervals ?? []).map((row) => row.user_id),
  );

  for (const userId of uniqueUserIds) {
    try {
      if (intervalsUserSet.has(userId)) {
        try {
          await syncIntervalsRecentActivities({
            supabase: admin,
            userId,
            daysBack: 7,
          });
          intervalsSyncedUsers += 1;
        } catch {
          // Keep cron running for adaptation/push even if one external API fetch fails
        }
      }

      const result = await evaluateAndApplyAdaptation({
        supabase: admin,
        userId,
      });
      evaluatedCount += 1;
      if (result.adapted) adaptedCount += 1;

      if (vapid.configured) {
        const [{ data: profile }, { data: subs }] = await Promise.all([
          admin
            .from("profiles")
            .select("timezone")
            .eq("user_id", userId)
            .maybeSingle(),
          admin
            .from("push_subscriptions")
            .select("reminder_hour")
            .eq("user_id", userId)
            .eq("enabled", true),
        ]);

        if (subs && subs.length > 0) {
          const tz = profile?.timezone ?? "Asia/Jakarta";
          const { hour, dateIso } = getLocalHourAndIso(tz);
          const matchingHour = subs.some((s) => s.reminder_hour === hour);

          if (matchingHour) {
            const { data: todaySession } = await admin
              .from("sessions")
              .select("id, title, type")
              .eq("user_id", userId)
              .eq("date", dateIso)
              .eq("status", "scheduled")
              .limit(1)
              .maybeSingle();

            if (todaySession && todaySession.type !== "rest") {
              const pushed = await sendWebPushToUser({
                supabase: admin,
                userId,
                payload: {
                  title: `Sesi Hari Ini: ${todaySession.title}`,
                  body: "Buka Cadenza untuk melihat target pace dan panduan latihan.",
                  url: `/plan/${todaySession.id}`,
                },
              });
              remindersSent += pushed.sent;
            }
          }
        }
      }
    } catch {
      failedCount += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    usersEvaluated: evaluatedCount,
    intervalsSyncedUsers,
    plansAdapted: adaptedCount,
    remindersSent,
    failures: failedCount,
  });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
