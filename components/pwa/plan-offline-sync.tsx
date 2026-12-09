"use client";

import * as React from "react";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import { saveCachedPlan14Days } from "@/lib/pwa/offline-db";

interface PlanOfflineSyncProps {
  userId: string;
  todayIso: string;
  raceDate: string | null;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
}

export function PlanOfflineSync({
  userId,
  todayIso,
  raceDate,
  weeks,
  sessions,
  logs,
}: PlanOfflineSyncProps) {
  React.useEffect(() => {
    void saveCachedPlan14Days({
      userId,
      todayIso,
      raceDate,
      weeks,
      sessions,
      logs,
    });
  }, [userId, todayIso, raceDate, weeks, sessions, logs]);

  return null;
}
