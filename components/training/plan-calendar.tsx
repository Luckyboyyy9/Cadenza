"use client";

import * as React from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Coffee,
} from "lucide-react";
import {
  DAY_SHORT_MON_FIRST,
  formatIsoDateShortId,
  formatMonthYearId,
  getShortDayLabelId,
  PHASE_LABELS,
  SESSION_TYPE_SHORT_LABELS,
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
import {
  addDaysIso,
  diffDaysIso,
  getDayOfWeekIso,
  getMondayOfWeekIso,
} from "@/lib/training/date";
import { getSessionHeartRateTarget } from "@/lib/training/zones";
import type { HeartRateRange, TrainingZones } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";
import { SessionCard } from "./session-card";

interface PlanCalendarProps {
  todayIso: string;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  raceDate: string | null;
  trainingZones?: TrainingZones | null;
}

type WeekFilterKey = "all" | "easy" | "speed" | "long_run" | "support" | "rest";

const DOT_CLASS: Record<ZoneStyleVariant, string> = {
  easy: "bg-zone-easy-strong dark:bg-zone-easy",
  steady: "bg-zone-steady-strong dark:bg-zone-steady",
  tempo: "bg-zone-tempo-strong dark:bg-zone-tempo",
  hard: "bg-zone-hard-strong dark:bg-zone-hard",
  strength: "bg-zone-strength-strong dark:bg-zone-strength",
  mobility: "bg-zone-mobility-strong dark:bg-zone-mobility",
  rest: "bg-zone-rest-strong dark:bg-zone-rest",
};

interface DayScheduleGroup {
  date: string;
  dow: number;
  isToday: boolean;
  primarySession: DbSessionRow | null;
  companionSessions: DbSessionRow[];
  hasEasy: boolean;
  hasSpeed: boolean;
  hasLongRun: boolean;
  hasSupportOnly: boolean;
  isRestOnly: boolean;
}

export function PlanCalendar({
  todayIso,
  weeks,
  sessions,
  logs,
  raceDate,
  trainingZones = null,
}: PlanCalendarProps) {
  const copy = TRAINING_UI_COPY.plan;
  const [viewMode, setViewMode] = React.useState<"week" | "month">("week");
  const [weekFilter, setWeekFilter] = React.useState<WeekFilterKey>("all");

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

  // Always anchor weekly calendar grid to Monday–Sunday to match Strava weekly mileage
  const weekStartIso = React.useMemo(() => {
    if (weekSessions.length > 0) {
      return getMondayOfWeekIso(weekSessions[0].date);
    }
    const baseMonday = getMondayOfWeekIso(sessions[0]?.date ?? todayIso);
    return addDaysIso(baseMonday, ((activeWeek?.weekIndex ?? 1) - 1) * 7);
  }, [weekSessions, sessions, todayIso, activeWeek]);

  // Build strict 7-day sequential schedule (no zig-zag gaps)
  const sevenDayGroups: DayScheduleGroup[] = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, offset) => {
      const date = addDaysIso(weekStartIso, offset);
      const dayItems = weekSessions.filter((s) => s.date === date);
      const nonRest = dayItems.filter((s) => s.type !== "rest");
      const primaryRun = nonRest.find((s) => isRunningSessionType(s.type));
      const primarySession = primaryRun ?? nonRest[0] ?? dayItems[0] ?? null;
      const companionSessions = primarySession
        ? nonRest.filter((s) => s.id !== primarySession.id)
        : [];

      const hasEasy = nonRest.some(
        (s) => s.type === "easy" || s.type === "recovery",
      );
      const hasSpeed = nonRest.some(
        (s) =>
          s.type === "tempo" ||
          s.type === "interval" ||
          s.type === "hill_strides" ||
          s.type === "race",
      );
      const hasLongRun = nonRest.some((s) => s.type === "long_run");
      const hasSupportOnly =
        !hasEasy &&
        !hasSpeed &&
        !hasLongRun &&
        nonRest.some((s) => s.type === "strength" || s.type === "mobility");
      const isRestOnly = !primarySession || primarySession.type === "rest";

      return {
        date,
        dow: getDayOfWeekIso(date),
        isToday: date === todayIso,
        primarySession,
        companionSessions,
        hasEasy,
        hasSpeed,
        hasLongRun,
        hasSupportOnly,
        isRestOnly,
      };
    });
  }, [weekStartIso, weekSessions, todayIso]);

  const filterCounts = React.useMemo(() => {
    return {
      all: sevenDayGroups.length,
      easy: sevenDayGroups.filter((d) => d.hasEasy).length,
      speed: sevenDayGroups.filter((d) => d.hasSpeed).length,
      long_run: sevenDayGroups.filter((d) => d.hasLongRun).length,
      support: sevenDayGroups.filter((d) => d.hasSupportOnly).length,
      rest: sevenDayGroups.filter((d) => d.isRestOnly).length,
    };
  }, [sevenDayGroups]);

  const visibleDays = React.useMemo(() => {
    if (weekFilter === "all") return sevenDayGroups;
    if (weekFilter === "easy") return sevenDayGroups.filter((d) => d.hasEasy);
    if (weekFilter === "speed") return sevenDayGroups.filter((d) => d.hasSpeed);
    if (weekFilter === "long_run")
      return sevenDayGroups.filter((d) => d.hasLongRun);
    if (weekFilter === "support")
      return sevenDayGroups.filter((d) => d.hasSupportOnly);
    return sevenDayGroups.filter((d) => d.isRestOnly);
  }, [sevenDayGroups, weekFilter]);

  const hrBySessionId = React.useMemo(() => {
    const map: Record<string, HeartRateRange | null> = {};
    if (!trainingZones) return map;
    for (const s of sessions) {
      map[s.id] = getSessionHeartRateTarget(s.type, trainingZones);
    }
    return map;
  }, [sessions, trainingZones]);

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

  const weekPct =
    activeWeek && activeWeek.targetKm > 0
      ? Math.min(100, Math.round((weekCompletedKm / activeWeek.targetKm) * 100))
      : 0;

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
      {/* Week / Month Control Header */}
      <BentoCard className="space-y-4 p-4 sm:p-5">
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
              <span className="text-xs font-semibold text-muted tabular-nums">
                {copy.raceCountdown(raceDaysRemaining)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/plan/calendar.ics"
              download="cadenza-jadwal-lari.ics"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-1.5 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <CalendarIcon
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              <span>Ekspor Kalender (.ics)</span>
            </a>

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
                className={`min-h-[36px] cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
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
                className={`min-h-[36px] cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  viewMode === "month"
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {copy.viewMonth}
              </button>
            </div>
          </div>
        </div>

        {viewMode === "week" && activeWeek ? (
          <div className="space-y-4 border-t border-border pt-3.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-label={copy.prevLabel}
                disabled={selectedWeekIndex <= (weeks[0]?.weekIndex ?? 1)}
                onClick={() => setSelectedWeekIndex((w) => Math.max(1, w - 1))}
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="min-w-0 flex-1 space-y-1.5 text-center">
                <div className="flex flex-wrap items-baseline justify-center gap-2">
                  <p className="text-base font-bold text-foreground tabular-nums">
                    Minggu {activeWeek.weekIndex} dari {weeks.length}
                  </p>
                  <span className="text-xs font-medium text-muted tabular-nums">
                    ·{" "}
                    {copy.targetVolumeLabel(
                      weekCompletedKm,
                      activeWeek.targetKm,
                    )}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mx-auto h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-3"
                >
                  <div
                    style={{ width: `${weekPct}%` }}
                    className="h-full rounded-full bg-primary transition-all"
                  />
                </div>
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
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* 7-Day Glance Strip: Instantly see which days are Easy, Speed, Long Run, or Rest */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {sevenDayGroups.map((day) => {
                const variant: ZoneStyleVariant = day.primarySession
                  ? SESSION_TYPE_ZONE_VARIANT[day.primarySession.type]
                  : "rest";
                const shortTag = day.primarySession
                  ? SESSION_TYPE_SHORT_LABELS[day.primarySession.type]
                  : "Libur";
                const dayNum = day.date.slice(8, 10).replace(/^0/, "");

                return (
                  <div
                    key={day.date}
                    className={`flex flex-col items-center rounded-xl border px-0.5 py-2 text-center sm:px-1 ${
                      day.isToday
                        ? "border-primary bg-primary/10"
                        : "border-border bg-surface-2/70"
                    }`}
                  >
                    <span className="text-[10px] font-semibold text-muted uppercase">
                      {getShortDayLabelId(day.dow)}
                    </span>
                    <span className="mt-0.5 text-xs font-bold text-foreground tabular-nums">
                      {dayNum}
                    </span>
                    <span
                      className={`mt-1.5 h-2 w-2 rounded-full ${DOT_CLASS[variant]}`}
                      aria-hidden="true"
                    />
                    <span className="mt-1 max-w-full truncate text-[9px] font-semibold tracking-tight text-foreground sm:text-[10px]">
                      {shortTag}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Quick Intensity Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Semua (${filterCounts.all})` },
                  { id: "easy", label: `Lari Santai (${filterCounts.easy})` },
                  {
                    id: "speed",
                    label: `Cepat & Tempo (${filterCounts.speed})`,
                  },
                  {
                    id: "long_run",
                    label: `Long Run (${filterCounts.long_run})`,
                  },
                  ...(filterCounts.support > 0
                    ? [
                        {
                          id: "support" as const,
                          label: `Kekuatan (${filterCounts.support})`,
                        },
                      ]
                    : []),
                  { id: "rest", label: `Istirahat (${filterCounts.rest})` },
                ] as const
              ).map((item) => {
                const active = weekFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setWeekFilter(item.id)}
                    className={`min-h-[32px] cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface-2 text-muted hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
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

            <div className="flex items-center gap-2 text-base font-bold text-foreground">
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
        <div className="space-y-2.5">
          {visibleDays.length === 0 ? (
            <BentoCard variant="inset" className="text-sm text-muted">
              Tidak ada sesi untuk filter ini di Minggu{" "}
              {activeWeek?.weekIndex ?? 1}.
            </BentoCard>
          ) : (
            visibleDays.map((day) => {
              if (!day.primarySession || day.primarySession.type === "rest") {
                const dateLabel = `${getShortDayLabelId(day.dow)}, ${formatIsoDateShortId(day.date)}`;
                return (
                  <div
                    key={day.date}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
                      day.isToday
                        ? "border-primary bg-surface"
                        : "border-border bg-surface-2/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Coffee
                        className="h-4 w-4 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-semibold text-foreground">
                          Hari Istirahat &amp; Pemulihan
                        </span>
                        <span className="ml-2 text-muted tabular-nums">
                          {dateLabel}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-lg bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-muted">
                      Libur
                    </span>
                  </div>
                );
              }

              return (
                <SessionCard
                  key={day.primarySession.id}
                  session={day.primarySession}
                  isToday={day.isToday}
                  companionSessions={day.companionSessions}
                  hrBySessionId={hrBySessionId}
                />
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <BentoCard className="p-3 sm:p-4">
            <div className="mb-2 grid grid-cols-7 gap-1 text-center">
              {DAY_SHORT_MON_FIRST.map((day) => (
                <span
                  key={day}
                  className="text-[11px] font-bold text-muted uppercase"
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
                      className={`text-xs font-bold tabular-nums ${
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
            <h2 className="text-xs font-bold tracking-wider text-muted uppercase">
              Jadwal {formatIsoDateShortId(selectedDate)}
            </h2>
            {selectedDaySessions.length > 0 ? (
              selectedDaySessions.map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  isToday={session.date === todayIso}
                  hrBySessionId={hrBySessionId}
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
