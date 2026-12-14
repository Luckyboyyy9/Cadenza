"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import {
  formatDurationMinutesId,
  formatIsoDateShortId,
  formatMetersAsKmId,
  getShortDayLabelId,
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  SESSION_TYPE_ZONE_VARIANT,
} from "@/lib/i18n/training-ui";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import { getDayOfWeekIso } from "@/lib/training/date";
import {
  listQueuedMutations,
  readCachedPlan14Days,
} from "@/lib/pwa/offline-db";
import {
  applyOfflineQueueToSessions,
  type CachedPlanSnapshot,
  type OfflineMutation,
} from "@/lib/pwa/sync-queue";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";

export function OfflinePlanViewer() {
  const copy = PWA_UI_COPY.offlinePage;
  const [snapshot, setSnapshot] = React.useState<CachedPlanSnapshot | null>(
    null,
  );
  const [queue, setQueue] = React.useState<OfflineMutation[]>([]);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    (async () => {
      const [cached, pendingQueue] = await Promise.all([
        readCachedPlan14Days(),
        listQueuedMutations(),
      ]);
      if (!active) return;
      setSnapshot(cached);
      setQueue(pendingQueue);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const pendingCount = queue.length;
  const sessionsWithQueue = React.useMemo(() => {
    if (!snapshot) return [];
    return applyOfflineQueueToSessions(snapshot.sessions, queue);
  }, [snapshot, queue]);

  return (
    <div className="space-y-4">
      <BentoCard variant="accent" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="volt" className="gap-1.5">
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.badge}
          </StickerChip>
        </div>

        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            {copy.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {copy.subtitle}
          </p>
        </div>

        {pendingCount > 0 ? (
          <p className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium text-foreground">
            {copy.pendingCountNote(pendingCount)}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="primary"
            onClick={() => window.location.reload()}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{copy.retryBtn}</span>
          </Button>
          <Link href="/today">
            <Button type="button" variant="secondary">
              {copy.backTodayBtn}
            </Button>
          </Link>
        </div>
      </BentoCard>

      <section className="space-y-3 border-t border-border pt-5">
        <h2 className="text-base font-bold tracking-tight text-foreground">
          {copy.cachedPlanTitle}
        </h2>

        {!loaded ? (
          <BentoCard variant="inset" className="text-sm text-muted">
            Memuat jadwal tersimpan...
          </BentoCard>
        ) : snapshot && sessionsWithQueue.length > 0 ? (
          <div className="space-y-2.5">
            {sessionsWithQueue.map((session) => {
              const dow = getDayOfWeekIso(session.date);
              return (
                <BentoCard key={session.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StickerChip
                        variant={SESSION_TYPE_ZONE_VARIANT[session.type]}
                      >
                        {SESSION_TYPE_LABELS[session.type]}
                      </StickerChip>
                      <span className="font-mono text-xs text-muted">
                        {getShortDayLabelId(dow)},{" "}
                        {formatIsoDateShortId(session.date)}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-muted">
                      {SESSION_STATUS_LABELS[session.status]}
                    </span>
                  </div>

                  <p className="font-sans text-base font-bold text-foreground">
                    {session.title}
                  </p>

                  <div className="flex flex-wrap gap-3 font-mono text-xs text-muted tabular-nums">
                    {session.plannedDistanceM &&
                    session.plannedDistanceM > 0 ? (
                      <span>
                        {formatMetersAsKmId(session.plannedDistanceM)}
                      </span>
                    ) : null}
                    {session.plannedDurationS &&
                    session.plannedDurationS > 0 ? (
                      <span>
                        {formatDurationMinutesId(session.plannedDurationS)}
                      </span>
                    ) : null}
                  </div>
                </BentoCard>
              );
            })}
          </div>
        ) : (
          <BentoCard variant="inset" className="text-sm text-muted">
            {copy.noCachedPlan}
          </BentoCard>
        )}
      </section>
    </div>
  );
}
