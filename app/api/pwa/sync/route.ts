import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  mergeOfflineLogWithWatchActivity,
  offlineSyncRequestSchema,
  resolveLastWriteWinsConflict,
} from "@/lib/pwa/sync-queue";
import {
  completeSessionQuick,
  logSessionManual,
  skipSessionWithRecalculation,
} from "@/services/session-mutation.service";

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi berakhir. Silakan masuk ulang." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format payload sinkronisasi tidak valid." },
      { status: 400 },
    );
  }

  const parsed = offlineSyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Daftar mutasi offline tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const ordered = [...parsed.data.mutations].sort((a, b) =>
    a.clientUpdatedAt.localeCompare(b.clientUpdatedAt),
  );

  const results: Array<{
    id: string;
    status: "applied" | "skipped_older" | "error";
    reason?: string;
  }> = [];

  for (const mutation of ordered) {
    if (mutation.userId !== user.id) {
      results.push({
        id: mutation.id,
        status: "error",
        reason: "Akses mutasi tidak cocok dengan akun aktif.",
      });
      continue;
    }

    try {
      // Check latest server timestamp for Last-Write-Wins conflict resolution
      const [{ data: latestLog }, { data: latestActivity }] = await Promise.all(
        [
          supabase
            .from("session_logs")
            .select("created_at")
            .eq("session_id", mutation.sessionId)
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("activities")
            .select("created_at, distance_m, moving_time_s")
            .eq("matched_session_id", mutation.sessionId)
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ],
      );

      const serverTimestamps = [
        latestLog?.created_at ?? null,
        latestActivity?.created_at ?? null,
      ].filter((v): v is string => v !== null);

      const latestServerIso =
        serverTimestamps.length > 0
          ? serverTimestamps.sort().slice(-1)[0]
          : null;

      const resolution = resolveLastWriteWinsConflict({
        clientUpdatedAt: mutation.clientUpdatedAt,
        serverUpdatedAt: latestServerIso,
      });

      if (resolution === "server_wins") {
        results.push({ id: mutation.id, status: "skipped_older" });
        continue;
      }

      if (mutation.type === "quick_complete") {
        await completeSessionQuick({
          supabase,
          userId: user.id,
          sessionId: mutation.sessionId,
        });
      } else if (mutation.type === "manual_log") {
        const mergedPayload = mergeOfflineLogWithWatchActivity({
          manualPayload: mutation.payload,
          watchActivity: latestActivity
            ? {
                distanceM: latestActivity.distance_m,
                movingTimeS: latestActivity.moving_time_s,
              }
            : null,
        });
        await logSessionManual({
          supabase,
          userId: user.id,
          sessionId: mutation.sessionId,
          rawInput: mergedPayload,
        });
      } else if (mutation.type === "skip_session") {
        await skipSessionWithRecalculation({
          supabase,
          userId: user.id,
          sessionId: mutation.sessionId,
        });
      }

      results.push({ id: mutation.id, status: "applied" });
    } catch (err: unknown) {
      results.push({
        id: mutation.id,
        status: "error",
        reason: err instanceof Error ? err.message : "Gagal sinkronisasi.",
      });
    }
  }

  return NextResponse.json({ results });
}
