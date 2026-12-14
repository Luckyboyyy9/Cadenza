"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Crown,
  Loader2,
  Mountain,
  Pencil,
  Plus,
  RotateCcw,
  Route,
  Trash2,
  Trophy,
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
import {
  findIndonesianEventById,
  getIndonesianEventsBySurface,
  resolveIndonesianEventRaceDate,
} from "@/lib/training/indonesia-events";
import { getSessionHeartRateTarget } from "@/lib/training/zones";
import type {
  HeartRateRange,
  RaceSurface,
  SecondaryRaceInput,
  SecondaryRacePriority,
  TrainingZones,
} from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { ToolbarButton } from "@/components/ui/toolbar-button";
import { EditGoalSheet } from "./edit-goal-sheet";
import { SessionCard } from "./session-card";

interface PlanCalendarProps {
  todayIso: string;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  raceDate: string | null;
  trainingZones?: TrainingZones | null;
  goalMeta?: {
    distanceM?: number;
    targetTimeS?: number | null;
    surface: RaceSurface;
    eventName: string | null;
    elevationGainM: number | null;
    maxAltitudeM?: number | null;
    secondaryRaces: SecondaryRaceInput[];
    planStartDate: string;
    planEndDate: string;
    totalWeeks?: number;
  } | null;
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
  goalMeta = null,
}: PlanCalendarProps) {
  const router = useRouter();
  const copy = TRAINING_UI_COPY.plan;
  const [viewMode, setViewMode] = React.useState<"week" | "month">("week");
  const [weekFilter, setWeekFilter] = React.useState<WeekFilterKey>("all");
  const [editGoalSheetOpen, setEditGoalSheetOpen] = React.useState(false);
  const [editGoalForceRaceMode, setEditGoalForceRaceMode] =
    React.useState(false);
  const [raceSheetOpen, setRaceSheetOpen] = React.useState(false);
  const [secEventPick, setSecEventPick] = React.useState("__custom__");
  const [secName, setSecName] = React.useState("");
  const [secDate, setSecDate] = React.useState(todayIso);
  const [secDistanceKm, setSecDistanceKm] = React.useState(10);
  const [secSurface, setSecSurface] = React.useState<RaceSurface>(
    goalMeta?.surface ?? "road",
  );
  const [secRole, setSecRole] = React.useState<
    SecondaryRacePriority | "promote_main"
  >("tune_up");
  const [secDemotePrevious, setSecDemotePrevious] = React.useState(true);
  const [secSaving, setSecSaving] = React.useState(false);
  const [secDeletingId, setSecDeletingId] = React.useState<string | null>(null);
  const [secPromotingId, setSecPromotingId] = React.useState<string | null>(
    null,
  );
  const [cancelSheetOpen, setCancelSheetOpen] = React.useState(false);
  const [cancellingPlan, setCancellingPlan] = React.useState(false);
  const minPromoDateIso = React.useMemo(
    () => addDaysIso(todayIso, 14),
    [todayIso],
  );

  const allEventOptions: DropdownOption[] = React.useMemo(
    () => [
      {
        value: "__custom__",
        label: "Input nama lomba sendiri",
        subtitle: "Road atau Trail bebas",
      },
      ...getIndonesianEventsBySurface("road")
        .concat(getIndonesianEventsBySurface("trail"))
        .map((ev) => ({
          value: ev.id,
          label: `${ev.name} (${ev.surface === "trail" ? "Trail" : "Road"})`,
          subtitle: `${ev.location} · ${ev.nextRaceDate ?? ev.typicalMonth} · ${ev.distances.map((d) => Math.round((d.distanceM / 1000) * 10) / 10).join("/")} km`,
        })),
    ],
    [],
  );

  const handlePromoteSecondaryRace = async (
    secondaryRaceId: string,
    raceName: string,
  ) => {
    setSecPromotingId(secondaryRaceId);
    try {
      const res = await fetch("/api/plan/edit-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "promote_secondary_race",
          secondaryRaceId,
          demotePreviousTo: "tune_up",
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        demotedPreviousRace?: { name: string } | null;
        demotionSkippedReason?: string | null;
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menjadikan Lomba Utama.");
        return;
      }
      const extra = json.demotedPreviousRace
        ? ` Lomba sebelumnya (${json.demotedPreviousRace.name}) disesuaikan menjadi Lomba Uji Coba.`
        : json.demotionSkippedReason
          ? ` ${json.demotionSkippedReason}`
          : "";
      toast.success(`${raceName} kini menjadi Lomba Utama.${extra}`);
      setRaceSheetOpen(false);
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat memperbarui Lomba Utama.");
    } finally {
      setSecPromotingId(null);
    }
  };

  const handleAddSecondaryRace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (secName.trim().length < 2) {
      toast.error("Masukkan nama lomba minimal 2 karakter.");
      return;
    }
    if (secRole === "promote_main" && secDate < minPromoDateIso) {
      toast.error(
        `Tanggal Lomba Utama baru minimal 14 hari dari hari ini (${minPromoDateIso}).`,
      );
      return;
    }
    setSecSaving(true);
    try {
      const pickedEvent =
        secEventPick !== "__custom__"
          ? findIndonesianEventById(secEventPick)
          : undefined;
      const distM = Math.round(
        Math.min(170, Math.max(3, secDistanceKm)) * 1000,
      );
      const effectiveSurface = pickedEvent?.surface ?? secSurface;

      if (secRole === "promote_main") {
        const res = await fetch("/api/plan/edit-goal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "promote_secondary_race",
            newMainRace: {
              name: secName.trim(),
              date: secDate,
              distanceM: distM,
              surface: effectiveSurface,
              elevationGainM: pickedEvent?.distances[0]?.elevationGainM,
              maxAltitudeM: pickedEvent?.maxAltitudeM,
            },
            demotePreviousTo: secDemotePrevious ? "tune_up" : "drop",
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          demotedPreviousRace?: { name: string } | null;
          demotionSkippedReason?: string | null;
        };
        if (!res.ok || !json.ok) {
          toast.error(json.error ?? "Gagal menetapkan Lomba Utama baru.");
          return;
        }
        const extra = json.demotedPreviousRace
          ? ` ${json.demotedPreviousRace.name} otomatis dijadwalkan sebagai Lomba Uji Coba.`
          : json.demotionSkippedReason
            ? ` ${json.demotionSkippedReason}`
            : "";
        toast.success(
          `${secName.trim()} ditetapkan sebagai Lomba Utama baru.${extra}`,
        );
        setSecName("");
        setSecEventPick("__custom__");
        setRaceSheetOpen(false);
        router.refresh();
        return;
      }

      const res = await fetch("/api/plan/secondary-race", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: secName.trim(),
          date: secDate,
          distanceM: distM,
          priority: secRole,
          surface: pickedEvent?.surface ?? goalMeta?.surface ?? "road",
          elevationGainM: pickedEvent?.distances[0]?.elevationGainM,
          maxAltitudeM: pickedEvent?.maxAltitudeM,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menambah lomba sisipan.");
        return;
      }
      toast.success(json.message ?? "Lomba sisipan berhasil ditambahkan.");
      setSecName("");
      setSecEventPick("__custom__");
      setRaceSheetOpen(false);
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat menyimpan lomba.");
    } finally {
      setSecSaving(false);
    }
  };

  const handleDeleteSecondaryRace = async (id: string) => {
    setSecDeletingId(id);
    try {
      const res = await fetch("/api/plan/secondary-race", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menghapus lomba sisipan.");
        return;
      }
      toast.success(json.message ?? "Lomba sisipan dihapus.");
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat menghapus lomba sisipan.");
    } finally {
      setSecDeletingId(null);
    }
  };

  const handleCancelPlan = async (goToOnboarding: boolean) => {
    setCancellingPlan(true);
    try {
      const res = await fetch("/api/plan/cancel", {
        method: "POST",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? "Gagal membatalkan rencana latihan.");
        return;
      }
      setCancelSheetOpen(false);
      toast.success(
        goToOnboarding
          ? "Rencana sebelumnya diarsipkan. Silakan buat jadwal baru."
          : "Rencana latihan aktif dibatalkan. Riwayat aktivitas jam tangan tetap tersimpan.",
      );
      if (goToOnboarding) {
        router.push("/onboarding");
      } else {
        router.refresh();
      }
    } catch {
      toast.error("Koneksi bermasalah saat membatalkan rencana latihan.");
    } finally {
      setCancellingPlan(false);
    }
  };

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
            {goalMeta ? (
              <StickerChip
                variant="outline"
                className="font-semibold normal-case"
              >
                {goalMeta.surface === "trail" ? (
                  <Mountain
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                ) : (
                  <Route
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {goalMeta.surface === "trail"
                    ? "Trail (Lintas Alam)"
                    : "Road (Jalan Raya)"}
                  {goalMeta.eventName ? ` · ${goalMeta.eventName}` : ""}
                </span>
              </StickerChip>
            ) : null}
            {activeWeek?.isCutback ? (
              <StickerChip variant="easy">{copy.cutbackBadge}</StickerChip>
            ) : null}
            {raceDaysRemaining !== null ? (
              <span className="text-xs font-semibold text-muted tabular-nums">
                {copy.raceCountdown(raceDaysRemaining)}
              </span>
            ) : goalMeta ? (
              <span className="text-xs font-semibold text-muted tabular-nums">
                Blok {goalMeta.totalWeeks ?? weeks.length} minggu · s.d.{" "}
                {formatIsoDateShortId(goalMeta.planEndDate)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {goalMeta ? (
              <>
                <ToolbarButton
                  onClick={() => {
                    setEditGoalForceRaceMode(false);
                    setEditGoalSheetOpen(true);
                  }}
                >
                  <Pencil
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>Edit Target</span>
                </ToolbarButton>
                <ToolbarButton onClick={() => setRaceSheetOpen(true)}>
                  <Trophy
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    Kelola Lomba
                    {goalMeta.secondaryRaces.length > 0
                      ? ` (${goalMeta.secondaryRaces.length})`
                      : ""}
                  </span>
                </ToolbarButton>
              </>
            ) : null}

            <ToolbarButton
              href="/api/plan/calendar.ics"
              download="cadenza-jadwal-lari.ics"
            >
              <CalendarIcon
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              <span>Ekspor Kalender (.ics)</span>
            </ToolbarButton>

            <ToolbarButton
              variant="danger"
              onClick={() => setCancelSheetOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Batalkan Rencana</span>
            </ToolbarButton>

            <SegmentedTabs
              ariaLabel="Mode tampilan kalender"
              layoutGroupId="plan-view-mode"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "week", label: copy.viewWeek },
                { value: "month", label: copy.viewMonth },
              ]}
            />
          </div>
        </div>

        {!raceDate && goalMeta ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs">
            <p className="text-foreground">
              Sedang di mode <strong>Blok Latihan</strong> (s.d.{" "}
              <span className="font-semibold tabular-nums">
                {formatIsoDateShortId(goalMeta.planEndDate)}
              </span>
              ). Baru mendaftar event lomba di tengah jalan?
            </p>
            <button
              type="button"
              onClick={() => {
                setEditGoalForceRaceMode(true);
                setEditGoalSheetOpen(true);
              }}
              className="min-h-[36px] shrink-0 cursor-pointer rounded-lg border border-primary bg-primary px-3 py-1.5 font-semibold text-on-primary transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              Tambahkan Event &amp; Sesuaikan Jadwal
            </button>
          </div>
        ) : null}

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
                    {activeWeek.targetElevationM &&
                    activeWeek.targetElevationM > 0
                      ? ` · +${activeWeek.targetElevationM.toLocaleString("id-ID")} m Total Tanjakan`
                      : ""}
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

      {goalMeta ? (
        <Sheet
          open={raceSheetOpen}
          onOpenChange={setRaceSheetOpen}
          title="Kelola Lomba Utama & Sisipan"
        >
          <div className="space-y-5">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                <Trophy className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Kelola Lomba Utama &amp; Multi-Race</span>
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Tiket lomba yang dibeli duluan tidak harus selamanya menjadi
                Lomba Utama. Kamu bisa menambah lomba uji coba, mengubah Lomba
                Sisipan menjadi Lomba Utama, atau menambah tiket puncak baru
                tanpa menghapus sesi latihan yang sudah selesai.
              </p>
            </div>

            {/* Active Main Goal Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 px-3.5 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
                  {raceDate ? "Lomba Utama Saat Ini" : "Blok Latihan Saat Ini"}
                </p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {goalMeta.eventName ||
                    `Target ${Math.round(((goalMeta.distanceM ?? 10_000) / 1000) * 10) / 10} km`}
                </p>
                <p className="mt-0.5 text-xs text-muted tabular-nums">
                  {Math.round(((goalMeta.distanceM ?? 10_000) / 1000) * 10) /
                    10}{" "}
                  km ·{" "}
                  {raceDate
                    ? formatIsoDateShortId(raceDate)
                    : "Belum ada tanggal lomba"}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setRaceSheetOpen(false);
                  setEditGoalForceRaceMode(!raceDate);
                  setEditGoalSheetOpen(true);
                }}
                className="min-h-[40px] px-3 text-xs"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                <span>{raceDate ? "Edit Target" : "Ubah ke Versi Lomba"}</span>
              </Button>
            </div>

            {goalMeta.secondaryRaces.length > 0 ? (
              <div className="space-y-2">
                <h3 className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
                  Lomba Sisipan Terdaftar ({goalMeta.secondaryRaces.length}/3)
                </h3>
                <ul className="space-y-2">
                  {goalMeta.secondaryRaces.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {r.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">
                          {formatIsoDateShortId(r.date)} ·{" "}
                          {Math.round((r.distanceM / 1000) * 10) / 10} km ·{" "}
                          {r.priority === "tune_up"
                            ? "Uji Coba (Pengurangan Beban Singkat)"
                            : "Lomba Santai"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            secPromotingId === r.id || secDeletingId === r.id
                          }
                          onClick={() =>
                            handlePromoteSecondaryRace(r.id, r.name)
                          }
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-40"
                        >
                          {secPromotingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Crown
                              className="h-3.5 w-3.5 text-primary"
                              aria-hidden="true"
                            />
                          )}
                          <span>Jadikan Utama</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            secDeletingId === r.id || secPromotingId === r.id
                          }
                          aria-label={`Hapus ${r.name}`}
                          onClick={() => handleDeleteSecondaryRace(r.id)}
                          className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-danger focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-40"
                        >
                          {secDeletingId === r.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <form
              onSubmit={handleAddSecondaryRace}
              className="space-y-4 rounded-2xl border border-border bg-surface-2 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Tambah Lomba / Tiket Baru</span>
                </div>
                {goalMeta.secondaryRaces.length >= 3 ? (
                  <span className="text-[11px] font-medium text-muted">
                    Sisipan 3/3 · hanya Lomba Utama Baru
                  </span>
                ) : null}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Pilih Event Lari Indonesia (opsional)
                </label>
                <CustomDropdown
                  searchable
                  searchPlaceholder="Cari Maybank, Borobudur, Rinjani..."
                  placeholder="Pilih dari katalog atau input sendiri"
                  value={secEventPick}
                  options={allEventOptions}
                  onChange={(val) => {
                    setSecEventPick(val);
                    if (val !== "__custom__") {
                      const ev = findIndonesianEventById(val);
                      if (ev) {
                        const firstDist = ev.distances[0];
                        setSecName(ev.name);
                        setSecSurface(ev.surface);
                        setSecDistanceKm(
                          firstDist
                            ? Math.round((firstDist.distanceM / 1000) * 10) / 10
                            : 10,
                        );
                        const resolved = resolveIndonesianEventRaceDate(
                          ev,
                          firstDist?.distanceM,
                          secRole === "promote_main"
                            ? minPromoDateIso
                            : todayIso,
                        );
                        if (
                          resolved.raceDate &&
                          (secRole === "promote_main" ||
                            resolved.raceDate <= goalMeta.planEndDate)
                        ) {
                          setSecDate(resolved.raceDate);
                        }
                      }
                    }
                  }}
                  ariaLabel="Pilih event lari Indonesia"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sheet-sec-name"
                    className="mb-1 block text-xs font-semibold text-foreground"
                  >
                    Nama Lomba
                  </label>
                  <input
                    id="sheet-sec-name"
                    type="text"
                    value={secName}
                    onChange={(e) => setSecName(e.target.value)}
                    placeholder="Mis. Maybank Marathon atau Jakarta 10K"
                    className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sheet-sec-km"
                    className="mb-1 block text-xs font-semibold text-foreground"
                  >
                    Jarak (km)
                  </label>
                  <input
                    id="sheet-sec-km"
                    type="number"
                    min={3}
                    max={170}
                    step={0.5}
                    value={secDistanceKm}
                    onChange={(e) => setSecDistanceKm(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sheet-sec-date"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  {secRole === "promote_main"
                    ? `Tanggal Lomba Utama Baru (minimal ${formatIsoDateShortId(minPromoDateIso)})`
                    : `Tanggal Lomba (rentang ${formatIsoDateShortId(todayIso)} – ${formatIsoDateShortId(goalMeta.planEndDate)})`}
                </label>
                <DatePicker
                  id="sheet-sec-date"
                  minDate={
                    secRole === "promote_main" ? minPromoDateIso : todayIso
                  }
                  maxDate={
                    secRole === "promote_main"
                      ? undefined
                      : goalMeta.planEndDate
                  }
                  value={secDate}
                  onChange={setSecDate}
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Peran Lomba Ini
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {goalMeta.secondaryRaces.length < 3 ? (
                    <>
                      <button
                        type="button"
                        aria-pressed={secRole === "tune_up"}
                        onClick={() => setSecRole("tune_up")}
                        className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          secRole === "tune_up"
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface text-foreground hover:bg-surface-3"
                        }`}
                      >
                        Uji Coba (Pengurangan Beban Singkat)
                      </button>
                      <button
                        type="button"
                        aria-pressed={secRole === "fun_run"}
                        onClick={() => setSecRole("fun_run")}
                        className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          secRole === "fun_run"
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface text-foreground hover:bg-surface-3"
                        }`}
                      >
                        Lomba Santai
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    aria-pressed={
                      secRole === "promote_main" ||
                      goalMeta.secondaryRaces.length >= 3
                    }
                    onClick={() => {
                      setSecRole("promote_main");
                      if (secDate < minPromoDateIso) {
                        setSecDate(addDaysIso(todayIso, 56));
                      }
                    }}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      secRole === "promote_main" ||
                      goalMeta.secondaryRaces.length >= 3
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface text-foreground hover:bg-surface-3"
                    }`}
                  >
                    Jadikan Lomba Utama Baru
                  </button>
                </div>
              </div>

              {secRole === "promote_main" ||
              goalMeta.secondaryRaces.length >= 3 ? (
                <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3">
                  {secEventPick === "__custom__" ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSecSurface("road")}
                        className={`min-h-[40px] cursor-pointer rounded-lg border px-2.5 text-xs font-semibold ${
                          secSurface === "road"
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface-2 text-foreground"
                        }`}
                      >
                        Road (Jalan Raya)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSecSurface("trail")}
                        className={`min-h-[40px] cursor-pointer rounded-lg border px-2.5 text-xs font-semibold ${
                          secSurface === "trail"
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface-2 text-foreground"
                        }`}
                      >
                        Trail (Lintas Alam)
                      </button>
                    </div>
                  ) : null}
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={secDemotePrevious}
                      onChange={(e) => setSecDemotePrevious(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                    />
                    <span>
                      Simpan Lomba Utama sebelumnya sebagai Lomba Uji Coba (bila
                      jaraknya lebih pendek dan berjarak aman &ge; 14/21 hari)
                    </span>
                  </label>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRaceSheetOpen(false)}
                  className="min-h-[44px]"
                >
                  Tutup
                </Button>
                <Button
                  type="submit"
                  disabled={secSaving}
                  className="min-h-[44px]"
                >
                  {secSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      <span>Menyesuaikan jadwal...</span>
                    </>
                  ) : secRole === "promote_main" ||
                    goalMeta.secondaryRaces.length >= 3 ? (
                    <span>Tetapkan Lomba Utama Baru</span>
                  ) : (
                    <span>Simpan &amp; Sesuaikan Jadwal</span>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </Sheet>
      ) : null}

      {goalMeta ? (
        <EditGoalSheet
          open={editGoalSheetOpen}
          onOpenChange={setEditGoalSheetOpen}
          todayIso={todayIso}
          initialRaceMode={editGoalForceRaceMode}
          goalMeta={{
            distanceM: goalMeta.distanceM ?? 10_000,
            raceDate,
            targetTimeS: goalMeta.targetTimeS ?? null,
            surface: goalMeta.surface,
            eventName: goalMeta.eventName,
            elevationGainM: goalMeta.elevationGainM,
            maxAltitudeM: goalMeta.maxAltitudeM ?? null,
            planStartDate: goalMeta.planStartDate,
            totalWeeks: goalMeta.totalWeeks ?? weeks.length,
            secondaryRaceCount: goalMeta.secondaryRaces.length,
          }}
        />
      ) : null}

      <Sheet
        open={cancelSheetOpen}
        onOpenChange={(open) => {
          if (!cancellingPlan) setCancelSheetOpen(open);
        }}
        title="Batalkan Rencana Latihan"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h3 className="font-sans text-lg font-bold text-foreground">
              Batalkan rencana latihan saat ini?
            </h3>
            <p className="text-sm leading-relaxed text-muted">
              Jadwal rencana yang sedang berjalan akan diarsipkan agar kamu bisa
              membuat program atau target lomba baru tanpa bentrok. Seluruh
              riwayat lari dari jam tangan, catatan progres, dan rekor pribadi
              tetap tersimpan aman.
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Button
              type="button"
              variant="primary"
              disabled={cancellingPlan}
              onClick={() => handleCancelPlan(true)}
              className="w-full"
            >
              {cancellingPlan ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  <span>Mengarsipkan rencana...</span>
                </>
              ) : (
                <span>Batalkan &amp; Buat Jadwal Baru</span>
              )}
            </Button>

            <Button
              type="button"
              variant="danger"
              disabled={cancellingPlan}
              onClick={() => handleCancelPlan(false)}
              className="w-full"
            >
              Batalkan Rencana Saja
            </Button>

            <Button
              type="button"
              variant="secondary"
              disabled={cancellingPlan}
              onClick={() => setCancelSheetOpen(false)}
              className="w-full"
            >
              Kembali
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
