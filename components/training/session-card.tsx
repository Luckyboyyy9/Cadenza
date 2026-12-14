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
import type { HeartRateRange, SessionStep } from "@/types/training";
import { StickerChip } from "@/components/ui/sticker-chip";

function summarizeMainStructure(structure: SessionStep[]): string | null {
  if (!structure || structure.length === 0) return null;
  const mainSteps = structure.filter(
    (s) =>
      s.zone !== "easy" || (typeof s.repeats === "number" && s.repeats > 1),
  );
  if (mainSteps.length === 0) return null;
  if (mainSteps.length === 1) return mainSteps[0]!.label;

  const distancesKnown = mainSteps.every(
    (s) => typeof s.distanceM === "number" && s.distanceM > 0,
  );
  if (distancesKnown && mainSteps.length <= 6) {
    return mainSteps
      .map((s) => {
        const d = s.distanceM!;
        const unit = d >= 1000 && d % 1000 === 0 ? `${d / 1000} km` : `${d}m`;
        return s.repeats && s.repeats > 1 ? `${s.repeats}×${unit}` : unit;
      })
      .join(" → ");
  }

  return mainSteps.map((s) => s.label).join(" · ");
}

interface SessionCardProps {
  session: DbSessionRow;
  isToday?: boolean;
  hrTarget?: HeartRateRange | null;
  companionSessions?: DbSessionRow[];
  hrBySessionId?: Record<string, HeartRateRange | null>;
  appearance?: "card" | "row";
  dimmed?: boolean;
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

/**
 * Displays a planned training session with optional companion strength/mobility
 * blocks. Supports "row" appearance for hairline-divided weekly agendas and
 * "card" appearance for month-day inspection.
 */
export function SessionCard({
  session,
  isToday = false,
  hrTarget = null,
  companionSessions = [],
  hrBySessionId,
  appearance = "card",
  dimmed = false,
}: SessionCardProps) {
  const zoneVariant = SESSION_TYPE_ZONE_VARIANT[session.type];
  const dow = getDayOfWeekIso(session.date);
  const dateDisplay = `${getShortDayLabelId(dow)}, ${formatIsoDateShortId(session.date)}`;
  const isCompleted = session.status === "completed";
  const isSkipped = session.status === "skipped";
  const resolvedHr = hrBySessionId?.[session.id] ?? hrTarget;
  const mainSetSummary = summarizeMainStructure(session.structure);

  const containerClass =
    appearance === "row"
      ? isToday
        ? "overflow-hidden rounded-2xl border border-accent bg-accent/5 ring-1 ring-accent/20 transition-opacity"
        : "transition-opacity"
      : isToday
        ? "overflow-hidden rounded-2xl border border-accent bg-surface shadow-[var(--shadow-card)] transition-opacity"
        : "overflow-hidden rounded-2xl border border-border bg-surface transition-opacity";

  return (
    <div className={`${containerClass} ${dimmed ? "opacity-35" : ""}`}>
      <Link
        href={`/plan/${session.id}`}
        className={`group relative flex min-h-[72px] items-stretch transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
          appearance === "row" && !isToday
            ? "rounded-xl hover:bg-surface-2/60"
            : "hover:bg-surface-2"
        }`}
      >
        <div
          aria-hidden="true"
          className={`w-1 shrink-0 rounded-full ${LEFT_BAR_CLASS[zoneVariant]} ${
            appearance === "row" && !isToday ? "my-3 ml-1" : ""
          }`}
        />

        <div
          className={`flex min-w-0 flex-1 flex-col justify-between gap-2 ${
            appearance === "row" && !isToday ? "px-3.5 py-4" : "p-3.5 sm:p-4"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StickerChip variant={zoneVariant}>
                {SESSION_TYPE_LABELS[session.type]}
              </StickerChip>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {dateDisplay}
              </span>
              {isToday ? (
                <StickerChip variant="volt" size="sm">
                  Hari Ini
                </StickerChip>
              ) : null}
            </div>

            <StickerChip
              variant={isCompleted ? "success" : "outline"}
              size="sm"
              className={`font-semibold normal-case ${
                isSkipped
                  ? "bg-surface-3 text-muted line-through"
                  : session.status === "moved"
                    ? "bg-secondary/15 text-foreground"
                    : !isCompleted
                      ? "text-muted"
                      : ""
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {SESSION_STATUS_LABELS[session.status]}
            </StickerChip>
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

              {mainSetSummary ? (
                <p className="mt-0.5 truncate text-xs text-muted">
                  Set utama: {mainSetSummary}
                </p>
              ) : null}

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
        <div
          className={`divide-y divide-border/70 border-t border-border/70 ${
            appearance === "row" && !isToday
              ? "mx-3 mb-2 rounded-xl bg-surface-2/40"
              : "bg-surface-2/60"
          }`}
        >
          {companionSessions.map((comp) => {
            const compCompleted = comp.status === "completed";
            return (
              <Link
                key={comp.id}
                href={`/plan/${comp.id}`}
                className="group flex min-h-[44px] items-center justify-between gap-3 px-4 py-2 text-xs transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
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
