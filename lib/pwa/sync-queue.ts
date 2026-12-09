import { z } from "zod";
import { addDaysIso } from "@/lib/training/date";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import { manualLogSchema } from "@/lib/training/session-actions";

export const offlineMutationSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(4).max(120),
    userId: z.string().uuid(),
    type: z.literal("quick_complete"),
    sessionId: z.string().uuid(),
    clientUpdatedAt: z.string().datetime(),
  }),
  z.object({
    id: z.string().min(4).max(120),
    userId: z.string().uuid(),
    type: z.literal("manual_log"),
    sessionId: z.string().uuid(),
    payload: manualLogSchema,
    clientUpdatedAt: z.string().datetime(),
  }),
  z.object({
    id: z.string().min(4).max(120),
    userId: z.string().uuid(),
    type: z.literal("skip_session"),
    sessionId: z.string().uuid(),
    clientUpdatedAt: z.string().datetime(),
  }),
]);

export type OfflineMutation = z.infer<typeof offlineMutationSchema>;

export const offlineSyncRequestSchema = z.object({
  mutations: z.array(offlineMutationSchema).max(50),
});

export interface CachedPlanSnapshot {
  key: "active";
  userId: string;
  cachedAt: string;
  todayIso: string;
  raceDate: string | null;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
}

/**
 * Slices the active plan down to the 14-day offline window (-2 days .. +14 days)
 * so cached offline storage remains lean and focused on upcoming workouts.
 */
export function slicePlanWindow14Days(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  todayIso: string;
}): {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
} {
  const windowStart = addDaysIso(options.todayIso, -2);
  const windowEnd = addDaysIso(options.todayIso, 14);

  const windowSessions = options.sessions.filter(
    (s) => s.date >= windowStart && s.date <= windowEnd,
  );
  const weekIdSet = new Set(windowSessions.map((s) => s.planWeekId));
  const sessionIdSet = new Set(windowSessions.map((s) => s.id));

  return {
    weeks: options.weeks.filter((w) => weekIdSet.has(w.id)),
    sessions: windowSessions,
    logs: options.logs.filter((l) => sessionIdSet.has(l.sessionId)),
  };
}

/**
 * Adds or deduplicates an offline mutation per session & mutation type using LWW timestamps.
 */
export function enqueueOrDeduplicateMutation(
  existingQueue: OfflineMutation[],
  incoming: OfflineMutation,
): OfflineMutation[] {
  const filtered = existingQueue.filter((item) => {
    if (item.sessionId !== incoming.sessionId) return true;
    // Supersede older quick_complete / skip_session / manual_log mutations for the same session
    if (item.type === incoming.type) {
      return (
        Date.parse(item.clientUpdatedAt) > Date.parse(incoming.clientUpdatedAt)
      );
    }
    if (
      (incoming.type === "skip_session" ||
        incoming.type === "quick_complete") &&
      (item.type === "skip_session" || item.type === "quick_complete")
    ) {
      return (
        Date.parse(item.clientUpdatedAt) > Date.parse(incoming.clientUpdatedAt)
      );
    }
    return true;
  });

  const hasNewerAlready = existingQueue.some(
    (item) =>
      item.sessionId === incoming.sessionId &&
      item.type === incoming.type &&
      Date.parse(item.clientUpdatedAt) > Date.parse(incoming.clientUpdatedAt),
  );

  const next = hasNewerAlready ? filtered : [...filtered, incoming];
  return next.sort((a, b) =>
    a.clientUpdatedAt.localeCompare(b.clientUpdatedAt),
  );
}

/**
 * Simple Last-Write-Wins conflict resolution comparing client mutation timestamp
 * against the latest server activity/log timestamp for the same session.
 */
export function resolveLastWriteWinsConflict(options: {
  clientUpdatedAt: string;
  serverUpdatedAt: string | null;
}): "client_wins" | "server_wins" {
  if (!options.serverUpdatedAt) {
    return "client_wins";
  }
  const clientMs = Date.parse(options.clientUpdatedAt);
  const serverMs = Date.parse(options.serverUpdatedAt);
  if (Number.isNaN(clientMs) || Number.isNaN(serverMs)) {
    return "client_wins";
  }
  return clientMs >= serverMs ? "client_wins" : "server_wins";
}

/**
 * Conflict resolution for offline manual logs vs already-synced smartwatch telemetry:
 * objective telemetry (distance/duration) from watch wins while user RPE, feeling, and notes merge in.
 */
export function mergeOfflineLogWithWatchActivity(options: {
  manualPayload: z.infer<typeof manualLogSchema>;
  watchActivity: {
    distanceM: number;
    movingTimeS: number;
  } | null;
}): z.infer<typeof manualLogSchema> {
  if (!options.watchActivity || options.watchActivity.distanceM <= 0) {
    return options.manualPayload;
  }
  return {
    ...options.manualPayload,
    actualDistanceKm:
      Math.round((options.watchActivity.distanceM / 1000) * 100) / 100,
    actualDurationMin: Math.max(
      1,
      Math.round((options.watchActivity.movingTimeS / 60) * 10) / 10,
    ),
  };
}

/**
 * Applies pending offline mutations optimistically onto cached sessions.
 */
export function applyOfflineQueueToSessions(
  sessions: DbSessionRow[],
  queue: OfflineMutation[],
): DbSessionRow[] {
  if (queue.length === 0) return sessions;

  const latestBySession = new Map<string, OfflineMutation>();
  for (const item of queue) {
    const prev = latestBySession.get(item.sessionId);
    if (
      !prev ||
      Date.parse(item.clientUpdatedAt) >= Date.parse(prev.clientUpdatedAt)
    ) {
      latestBySession.set(item.sessionId, item);
    }
  }

  return sessions.map((session) => {
    const pending = latestBySession.get(session.id);
    if (!pending) return session;
    return {
      ...session,
      status: pending.type === "skip_session" ? "skipped" : "completed",
    };
  });
}
