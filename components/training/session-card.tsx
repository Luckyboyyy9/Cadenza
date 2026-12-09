import Link from "next/link";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Footprints,
  HeartPulse,
  Sparkles,
} from "lucide-react";
import {
  formatDurationMinutesId,
  formatIsoDateShortId,
  formatMetersAsKmId,
  formatPaceWindowId,
  getShortDayLabelId,
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  SESSION_TYPE_ZONE_VARIANT,
  type ZoneStyleVariant,
} from "@/lib/i18n/training-ui";
import { getDayOfWeekIso } from "@/lib/training/date";
import type { DbSessionRow } from "@/lib/training/dashboard";
import type { HeartRateRange } from "@/types/training";
import { StickerChip } from "@/components/ui/sticker-chip";

interface SessionCardProps {
  session: DbSessionRow;
  isToday?: boolean;
  hrTarget?: HeartRateRange | null;
  companionSessions?: DbSessionRow[];
  hrBySessionId?: Record<string, HeartRateRange | null>;
}

const LEFT_BAR_CLASS: Record<ZoneStyleVariant, string> = {
  easy: "bg-zone-easy-strong dark:bg-zone-easy",
  steady: "bg-zone-steady-strong dark:bg-zone-steady",
  tempo: "bg-zone-tempo-strong dark:bg-zone-tempo",
  hard: "bg-zone-hard-strong dark:bg-zone-hard",
  strength: "bg-zone-strength-strong dark:bg-zone-strength",
  mobility: "bg-zone-mobility-strong dark:bg-zone-mobility",
  rest: "bg-zone-rest-strong dark:bg-zone-rest",
};

export function SessionCard({
  session,
  isToday = false,
  hrTarget = null,
  companionSessions = [],
  hrBySessionId,
}: SessionCardProps) {
  const zoneVariant = SESSION_TYPE_ZONE_VARIANT[session.type];
  const dow = getDayOfWeekIso(session.date);
  const dateDisplay = `${getShortDayLabelId(dow)}, ${formatIsoDateShortId(session.date)}`;
  const isCompleted = session.status === "completed";
  const isSkipped = session.status === "skipped";
  const resolvedHr = hrBySessionId?.[session.id] ?? hrTarget;

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition-colors ${
        isToday
          ? "border-primary bg-surface shadow-[var(--shadow-card)]"
          : "border-border bg-surface"
      }`}
    >
      <Link
        href={`/plan/${session.id}`}
        className="group relative flex min-h-[72px] items-stretch transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
        <div
          aria-hidden="true"
          className={`w-1 shrink-0 ${LEFT_BAR_CLASS[zoneVariant]}`}
        />

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StickerChip variant={zoneVariant}>
                {SESSION_TYPE_LABELS[session.type]}
              </StickerChip>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {dateDisplay}
              </span>
              {isToday ? (
                <span className="rounded-md bg-volt px-1.5 py-0.5 text-[10px] font-bold text-ink uppercase">
                  Hari Ini
                </span>
              ) : null}
            </div>

            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                isCompleted
                  ? "bg-zone-easy text-ink"
                  : isSkipped
                    ? "bg-surface-3 text-muted line-through"
                    : session.status === "moved"
                      ? "bg-secondary/15 text-foreground"
                      : "bg-surface-2 text-muted"
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {SESSION_STATUS_LABELS[session.status]}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3
                className={`truncate text-base font-bold ${
                  isSkipped ? "text-muted line-through" : "text-foreground"
                }`}
              >
                {session.title}
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted tabular-nums">
                {session.plannedDistanceM && session.plannedDistanceM > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                    <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatMetersAsKmId(session.plannedDistanceM)}
                  </span>
                ) : null}
                {session.plannedDurationS && session.plannedDurationS > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDurationMinutesId(session.plannedDurationS)}
                  </span>
                ) : null}
                {resolvedHr ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                    <HeartPulse
                      className="h-3.5 w-3.5 text-zone-easy-strong dark:text-zone-easy"
                      aria-hidden="true"
                    />
                    Zona {resolvedHr.zoneNumber} ({resolvedHr.minBpm}–
                    {resolvedHr.maxBpm})
                  </span>
                ) : null}
                {session.targetPaceLowS ? (
                  <span>
                    Acuan{" "}
                    {formatPaceWindowId(
                      session.targetPaceLowS,
                      session.targetPaceHighS,
                    )}
                  </span>
                ) : null}
              </div>
            </div>

            <ChevronRight
              className="h-5 w-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
        </div>
      </Link>

      {companionSessions.length > 0 ? (
        <div className="divide-y divide-border border-t border-border bg-surface-2/60">
          {companionSessions.map((comp) => {
            const compCompleted = comp.status === "completed";
            return (
              <Link
                key={comp.id}
                href={`/plan/${comp.id}`}
                className="group flex min-h-[44px] items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {comp.type === "strength" ? (
                    <Dumbbell
                      className="h-3.5 w-3.5 shrink-0 text-zone-strength-strong dark:text-zone-strength"
                      aria-hidden="true"
                    />
                  ) : (
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 text-zone-mobility-strong dark:text-zone-mobility"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate font-semibold text-foreground">
                    + {comp.title}
                  </span>
                  {comp.plannedDurationS && comp.plannedDurationS > 0 ? (
                    <span className="shrink-0 text-muted tabular-nums">
                      · {formatDurationMinutesId(comp.plannedDurationS)}
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {compCompleted ? (
                    <span className="rounded-md bg-zone-easy px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                      Selesai
                    </span>
                  ) : null}
                  <ChevronRight
                    className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
