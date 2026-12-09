"use client";

import * as React from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  DAY_SHORT_MON_FIRST,
  formatIsoDateShortId,
  formatMonthYearId,
  PHASE_LABELS,
  SESSION_TYPE_ZONE_VARIANT,
  TRAINING_UI_COPY,
  type ZoneStyleVariant,
} from "@/lib/i18n/training-ui";
import {
  buildMonthGrid,
  isRunningSessionType,
  type DbPlanWeekRow,
  type DbSessionLogSummary,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import { diffDaysIso } from "@/lib/training/date";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";
import { SessionCard } from "./session-card";

interface PlanCalendarProps {
  todayIso: string;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  raceDate: string | null;
}

const DOT_CLASS: Record<ZoneStyleVariant, string> = {
  easy: "bg-zone-easy-strong dark:bg-zone-easy",
  steady: "bg-zone-steady-strong dark:bg-zone-steady",
  tempo: "bg-zone-tempo-strong dark:bg-zone-tempo",
  hard: "bg-zone-hard-strong dark:bg-zone-hard",
  strength: "bg-zone-strength-strong dark:bg-zone-strength",
  mobility: "bg-zone-mobility-strong dark:bg-zone-mobility",
  rest: "bg-zone-rest-strong dark:bg-zone-rest",
};

export function PlanCalendar({
  todayIso,
  weeks,
  sessions,
  logs,
  raceDate,
}: PlanCalendarProps) {
  const copy = TRAINING_UI_COPY.plan;
  const [viewMode, setViewMode] = React.useState<"week" | "month">("week");

  // Default to the week containing todayIso (or Week 1)
  const defaultWeekIndex = React.useMemo(() => {
    const todaySession = sessions.find((s) => s.date === todayIso);
    if (todaySession) {
      const w = weeks.find((wk) => wk.id === todaySession.planWeekId);
      if (w) return w.weekIndex;
    }
    return weeks[0]?.weekIndex ?? 1;
  }, [sessions, todayIso, weeks]);

  const [selectedWeekIndex, setSelectedWeekIndex] =
    React.useState(defaultWeekIndex);

  const initialYear = Number(todayIso.slice(0, 4));
  const initialMonth0 = Number(todayIso.slice(5, 7)) - 1;
  const [monthCursor, setMonthCursor] = React.useState({
    year: initialYear,
    month0: initialMonth0,
  });
  const [selectedDate, setSelectedDate] = React.useState(todayIso);

  const activeWeek =
    weeks.find((w) => w.weekIndex === selectedWeekIndex) ?? weeks[0] ?? null;

  const weekSessions = React.useMemo(() => {
    if (!activeWeek) return [];
    return sessions
      .filter((s) => s.planWeekId === activeWeek.id)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [activeWeek, sessions]);

  const weekCompletedKm = React.useMemo(() => {
    const logMap = new Map<string, number>();
    for (const l of logs) {
      if (l.actualDistanceM !== null) {
        logMap.set(l.sessionId, l.actualDistanceM);
      }
    }
    const meters = weekSessions
      .filter((s) => isRunningSessionType(s.type) && s.status === "completed")
      .reduce(
        (sum, s) => sum + (logMap.get(s.id) ?? s.plannedDistanceM ?? 0),
        0,
      );
    return Math.round((meters / 1000) * 10) / 10;
  }, [logs, weekSessions]);

  const monthCells = React.useMemo(
    () =>
      buildMonthGrid({
        year: monthCursor.year,
        monthIndex0: monthCursor.month0,
        todayIso,
        sessions,
      }),
    [monthCursor, todayIso, sessions],
  );

  const selectedDaySessions = React.useMemo(
    () => sessions.filter((s) => s.date === selectedDate),
    [sessions, selectedDate],
  );

  const raceDaysRemaining = raceDate ? diffDaysIso(todayIso, raceDate) : null;

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const nextMonth = prev.month0 + delta;
      if (nextMonth < 0) return { year: prev.year - 1, month0: 11 };
      if (nextMonth > 11) return { year: prev.year + 1, month0: 0 };
      return { year: prev.year, month0: nextMonth };
    });
  };

  return (
    <div className="space-y-4">
      {/* Phase header, countdown & Week/Month mode switcher */}
      <BentoCard className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {activeWeek ? (
              <StickerChip variant="volt">
                {PHASE_LABELS[activeWeek.phase]}
              </StickerChip>
            ) : null}
            {activeWeek?.isCutback ? (
              <StickerChip variant="easy">{copy.cutbackBadge}</StickerChip>
            ) : null}
            {raceDaysRemaining !== null ? (
              <span className="font-mono text-xs font-bold text-foreground tabular-nums">
                {copy.raceCountdown(raceDaysRemaining)}
              </span>
            ) : null}
          </div>

          <div
            role="tablist"
            aria-label="Mode tampilan kalender"
            className="inline-flex rounded-xl border border-border bg-surface-2 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "week"}
              onClick={() => setViewMode("week")}
              className={`min-h-[36px] cursor-pointer rounded-lg px-3 font-sans text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                viewMode === "week"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {copy.viewWeek}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "month"}
              onClick={() => setViewMode("month")}
              className={`min-h-[36px] cursor-pointer rounded-lg px-3 font-sans text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                viewMode === "month"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {copy.viewMonth}
            </button>
          </div>
        </div>

        {viewMode === "week" && activeWeek ? (
          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <button
              type="button"
              aria-label={copy.prevLabel}
              disabled={selectedWeekIndex <= (weeks[0]?.weekIndex ?? 1)}
              onClick={() => setSelectedWeekIndex((w) => Math.max(1, w - 1))}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="text-center">
              <p className="font-display text-base font-bold text-foreground">
                {copy.weekLabel(activeWeek.weekIndex)}{" "}
                <span className="font-mono text-xs font-normal text-muted">
                  / {weeks.length}
                </span>
              </p>
              <p className="font-mono text-xs text-muted tabular-nums">
                {copy.targetVolumeLabel(weekCompletedKm, activeWeek.targetKm)}
              </p>
            </div>

            <button
              type="button"
              aria-label={copy.nextLabel}
              disabled={
                selectedWeekIndex >= (weeks[weeks.length - 1]?.weekIndex ?? 1)
              }
              onClick={() =>
                setSelectedWeekIndex((w) =>
                  Math.min(weeks[weeks.length - 1]?.weekIndex ?? w, w + 1),
                )
              }
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => shiftMonth(-1)}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 font-display text-base font-bold text-foreground">
              <CalendarIcon
                className="h-4 w-4 text-secondary"
                aria-hidden="true"
              />
              <span>
                {formatMonthYearId(monthCursor.year, monthCursor.month0)}
              </span>
            </div>

            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => shiftMonth(1)}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </BentoCard>

      {viewMode === "week" ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {weekSessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              isToday={session.date === todayIso}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <BentoCard className="p-3 sm:p-4">
            <div className="mb-2 grid grid-cols-7 gap-1 text-center">
              {DAY_SHORT_MON_FIRST.map((day) => (
                <span
                  key={day}
                  className="font-mono text-[11px] font-bold text-muted uppercase"
                >
                  {day}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell) => {
                const isSelected = cell.date === selectedDate;
                const dayNum = cell.date.slice(8, 10).replace(/^0/, "");
                const nonRest = cell.sessions.filter((s) => s.type !== "rest");

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    aria-pressed={isSelected}
                    aria-label={`${formatIsoDateShortId(cell.date)}${nonRest.length > 0 ? `, ${nonRest.length} sesi` : ""}`}
                    className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-between rounded-xl border p-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                      isSelected
                        ? "border-primary bg-surface-2 shadow-sm"
                        : cell.isToday
                          ? "border-volt bg-volt/15"
                          : "border-transparent hover:bg-surface-2"
                    } ${!cell.inCurrentMonth ? "opacity-40" : ""}`}
                  >
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        cell.isToday
                          ? "rounded-full bg-volt px-1.5 py-0.5 text-ink"
                          : "text-foreground"
                      }`}
                    >
                      {dayNum}
                    </span>

                    <div className="flex items-center gap-0.5">
                      {nonRest.slice(0, 3).map((s) => (
                        <span
                          key={s.id}
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[SESSION_TYPE_ZONE_VARIANT[s.type]]}`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </BentoCard>

          <section aria-live="polite" className="space-y-2.5">
            <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              Jadwal {formatIsoDateShortId(selectedDate)}
            </h2>
            {selectedDaySessions.length > 0 ? (
              selectedDaySessions.map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  isToday={session.date === todayIso}
                />
              ))
            ) : (
              <BentoCard variant="inset" className="text-sm text-muted">
                {copy.emptyDay}
              </BentoCard>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
