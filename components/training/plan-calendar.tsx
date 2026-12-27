"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Crown,
  Flag,
  Loader2,
  Mountain,
  Pencil,
  Plus,
  RotateCcw,
  Route,
  ShieldCheck,
  Trash2,
  Trophy,
  Watch,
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
  isRunningSessionType,
  type DbPlanWeekRow,
  type DbSessionLogSummary,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import {
  buildIntegratedCalendarData,
  type IntegratedCalendarActivity,
} from "@/lib/training/calendar-v2";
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
import { ChoicePill } from "@/components/ui/choice-pill";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { MetricRowList } from "@/components/ui/metric-row-list";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { TelemetrySection } from "@/components/ui/telemetry-section";
import { ToolbarButton } from "@/components/ui/toolbar-button";
import { EditGoalSheet } from "./edit-goal-sheet";
import { SessionCard } from "./session-card";

interface PlanCalendarProps {
  todayIso: string;
  timezone?: string;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  calendarActivities?: IntegratedCalendarActivity[];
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
  hasSupport: boolean;
  isRestOnly: boolean;
}

function formatDistanceLabelKm(distanceM?: number): string {
  const km = Math.round(((distanceM ?? 10_000) / 1000) * 10) / 10;
  if (Math.abs(km - 21.1) < 0.2 || distanceM === 21_097) {
    return "Half Marathon";
  }
  if (Math.abs(km - 42.2) < 0.2 || distanceM === 42_195) {
    return "Marathon";
  }
  return `${km} km`;
}

function summarizePlanPhaseRoadmap(weeks: DbPlanWeekRow[]): string {
  if (weeks.length === 0) return "";
  const buildWeeks = weeks.filter((w) => w.phase === "build");
  const peakWeeks = weeks.filter((w) => w.phase === "peak");
  const taperWeeks = weeks.filter((w) => w.phase === "taper");

  const parts: string[] = [];
  if (buildWeeks.length > 0) {
    parts.push(
      `Tahap Build sampai Minggu ${buildWeeks[buildWeeks.length - 1]!.weekIndex}`,
    );
  }
  if (peakWeeks.length > 0) {
    parts.push(
      `Puncak di Minggu ${peakWeeks[0]!.weekIndex}${peakWeeks.length > 1 ? `–${peakWeeks[peakWeeks.length - 1]!.weekIndex}` : ""}`,
    );
  }
  if (taperWeeks.length > 0) {
    parts.push(
      `Pengurangan Beban Menjelang Lomba (${taperWeeks.length} minggu terakhir)`,
    );
  }
  return parts.length > 0
    ? `${parts.join(", lalu ")}.`
    : "Tahapan latihan disesuaikan bertahap menjaga konsistensi aman.";
}

/**
 * Editorial /plan interactive view:
 * - Main column: prominent week hero ("Minggu N"), accent progress bar,
 *   7-day Monday-Sunday hairline agenda with accent frame on today, or multi-month grid.
 * - Side panel (moves below on mobile): Main race countdown, clickable N-week
 *   progression strip, weekly summary, multi-race manager, and cancel plan dialog.
 */
export function PlanCalendar({
  todayIso,
  timezone = "Asia/Jakarta",
  weeks,
  sessions,
  logs,
  calendarActivities = [],
  raceDate,
  trainingZones = null,
  goalMeta = null,
}: PlanCalendarProps) {
  const router = useRouter();
  const copy = TRAINING_UI_COPY.plan;
  const [viewMode, setViewMode] = React.useState<"week" | "month" | "agenda">(
    "week",
  );
  const [calendarFilter, setCalendarFilter] = React.useState<
    "all" | "planned" | "completed" | "races"
  >("all");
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

  // Always anchor weekly calendar grid to Monday-Sunday to match Strava weekly mileage
  const weekStartIso = React.useMemo(() => {
    if (weekSessions.length > 0) {
      return getMondayOfWeekIso(weekSessions[0]!.date);
    }
    const baseMonday = getMondayOfWeekIso(sessions[0]?.date ?? todayIso);
    return addDaysIso(baseMonday, ((activeWeek?.weekIndex ?? 1) - 1) * 7);
  }, [weekSessions, sessions, todayIso, activeWeek]);

  const weekEndIso = React.useMemo(
    () => addDaysIso(weekStartIso, 6),
    [weekStartIso],
  );

  // Build strict 7-day sequential schedule (Monday -> Sunday)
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
      const hasSupport = nonRest.some(
        (s) => s.type === "strength" || s.type === "mobility",
      );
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
        hasSupport,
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
      support: sevenDayGroups.filter((d) => d.hasSupport).length,
      rest: sevenDayGroups.filter((d) => d.isRestOnly).length,
    };
  }, [sevenDayGroups]);

  const matchesWeekFilter = React.useCallback(
    (day: DayScheduleGroup): boolean => {
      if (weekFilter === "all") return true;
      if (weekFilter === "easy") return day.hasEasy;
      if (weekFilter === "speed") return day.hasSpeed;
      if (weekFilter === "long_run") return day.hasLongRun;
      if (weekFilter === "support") return day.hasSupport;
      return day.isRestOnly;
    },
    [weekFilter],
  );

  const hrBySessionId = React.useMemo(() => {
    const map: Record<string, HeartRateRange | null> = {};
    if (!trainingZones) return map;
    for (const s of sessions) {
      map[s.id] = getSessionHeartRateTarget(s.type, trainingZones);
    }
    return map;
  }, [sessions, trainingZones]);

  const weekRunSessions = React.useMemo(
    () => weekSessions.filter((s) => isRunningSessionType(s.type)),
    [weekSessions],
  );
  const completedRunCount = React.useMemo(
    () => weekRunSessions.filter((s) => s.status === "completed").length,
    [weekRunSessions],
  );

  const weekSupportSummary = React.useMemo(() => {
    const supportSessions = weekSessions.filter(
      (s) => s.type === "strength" || s.type === "mobility",
    );
    const hasStrength = supportSessions.some((s) => s.type === "strength");
    const hasMobility = supportSessions.some((s) => s.type === "mobility");
    const labels: string[] = [];
    if (hasStrength) labels.push("Kekuatan");
    if (hasMobility) labels.push("Mobilitas");
    return {
      count: supportSessions.length,
      labelText: labels.length > 0 ? labels.join(", ") : "—",
    };
  }, [weekSessions]);

  const weekCompletedKm = React.useMemo(() => {
    const logMap = new Map<string, number>();
    for (const l of logs) {
      if (l.actualDistanceM !== null) {
        logMap.set(l.sessionId, l.actualDistanceM);
      }
    }
    const meters = weekRunSessions
      .filter((s) => s.status === "completed")
      .reduce(
        (sum, s) => sum + (logMap.get(s.id) ?? s.plannedDistanceM ?? 0),
        0,
      );
    return Math.round((meters / 1000) * 10) / 10;
  }, [logs, weekRunSessions]);

  const weekPct =
    activeWeek && activeWeek.targetKm > 0
      ? Math.min(100, Math.round((weekCompletedKm / activeWeek.targetKm) * 100))
      : 0;

  const monthAnchorDate = `${monthCursor.year}-${String(monthCursor.month0 + 1).padStart(2, "0")}-01`;

  const integratedMonth = React.useMemo(
    () =>
      buildIntegratedCalendarData({
        monthAnchorDate,
        todayIso,
        timezone,
        weeks,
        sessions,
        logs,
        activities: calendarActivities,
        mainRaceDate: raceDate,
        mainRaceTitle:
          goalMeta?.eventName || formatDistanceLabelKm(goalMeta?.distanceM),
        mainRaceDistanceM: goalMeta?.distanceM ?? 10_000,
        secondaryRaces: goalMeta?.secondaryRaces ?? [],
      }),
    [
      monthAnchorDate,
      todayIso,
      timezone,
      weeks,
      sessions,
      logs,
      calendarActivities,
      raceDate,
      goalMeta,
    ],
  );

  const monthCells = integratedMonth.monthCells;

  const selectedDaySessions = React.useMemo(
    () => sessions.filter((s) => s.date === selectedDate),
    [sessions, selectedDate],
  );
  const selectedDayActivities = React.useMemo(
    () => integratedMonth.activitiesByDate.get(selectedDate) ?? [],
    [integratedMonth, selectedDate],
  );
  const selectedDayRaces = React.useMemo(
    () => integratedMonth.racesByDate.get(selectedDate) ?? [],
    [integratedMonth, selectedDate],
  );

  const raceDaysRemaining = raceDate ? diffDaysIso(todayIso, raceDate) : null;
  const daysSinceRace =
    raceDate && todayIso > raceDate ? diffDaysIso(raceDate, todayIso) : null;

  const roadmapText = React.useMemo(
    () => summarizePlanPhaseRoadmap(weeks),
    [weeks],
  );

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const nextMonth = prev.month0 + delta;
      if (nextMonth < 0) return { year: prev.year - 1, month0: 11 };
      if (nextMonth > 11) return { year: prev.year + 1, month0: 0 };
      return { year: prev.year, month0: nextMonth };
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: View Mode + Surface Chip + Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedTabs
            ariaLabel="Mode tampilan kalender"
            layoutGroupId="plan-view-mode"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: "week", label: copy.viewWeek },
              { value: "month", label: copy.viewMonth },
              { value: "agenda", label: "Agenda" },
            ]}
          />

          {goalMeta ? (
            <StickerChip
              variant="outline"
              className="font-semibold normal-case"
            >
              {goalMeta.surface === "trail" ? (
                <Mountain
                  className="h-3.5 w-3.5 text-accent"
                  aria-hidden="true"
                />
              ) : (
                <Route className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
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
                <Pencil className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <span>Edit Target</span>
              </ToolbarButton>
              <ToolbarButton onClick={() => setRaceSheetOpen(true)}>
                <Trophy className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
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
              className="h-3.5 w-3.5 text-muted"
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
        </div>
      </div>

      {/* FR-20c Post-Race Recovery Banner on /plan */}
      {daysSinceRace !== null && daysSinceRace > 0 ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-zone-easy-strong/40 bg-zone-easy/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-foreground">
                Pemulihan Pasca-Lomba (Hari ke-{Math.min(14, daysSinceRace)}{" "}
                dari 14)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Hari lomba utama sudah terlewati. Prioritaskan lari pemulihan
                ringan selama 7–14 hari sebelum memulai blok target lomba baru.
              </p>
            </div>
          </div>
          <Link href="/onboarding" className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-[44px] gap-1.5"
            >
              <span>Mulai Blok Baru Aman</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      ) : null}

      {/* Mid-block Add Event Notice (no raceDate yet) */}
      {!raceDate && goalMeta ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-xs">
          <p className="text-foreground">
            Sedang di mode <strong>Blok Latihan</strong> (s.d.{" "}
            <span className="font-semibold tabular-nums">
              {formatIsoDateShortId(goalMeta.planEndDate)}
            </span>
            ). Baru mendaftar event lomba di tengah jalan?
          </p>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setEditGoalForceRaceMode(true);
              setEditGoalSheetOpen(true);
            }}
            className="min-h-[44px] shrink-0"
          >
            Tambahkan Event &amp; Sesuaikan Jadwal
          </Button>
        </div>
      ) : null}

      {/* Main 2-Column Editorial Grid: Agenda on left (desktop) / top (mobile); Side Panel right / bottom */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-6 lg:col-span-8">
          {viewMode === "week" && activeWeek ? (
            <>
              {/* Editorial Week Hero Header */}
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
                        Minggu {activeWeek.weekIndex}
                      </h2>
                      <span className="text-sm font-medium text-muted tabular-nums">
                        dari {weeks.length}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted tabular-nums">
                      {formatIsoDateShortId(weekStartIso)} –{" "}
                      {formatIsoDateShortId(weekEndIso)} ·{" "}
                      {PHASE_LABELS[activeWeek.phase]}
                      {activeWeek.targetElevationM &&
                      activeWeek.targetElevationM > 0
                        ? ` · +${activeWeek.targetElevationM.toLocaleString("id-ID")} m Total Tanjakan`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={copy.prevLabel}
                      disabled={selectedWeekIndex <= (weeks[0]?.weekIndex ?? 1)}
                      onClick={() =>
                        setSelectedWeekIndex((w) => Math.max(1, w - 1))
                      }
                      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={copy.nextLabel}
                      disabled={
                        selectedWeekIndex >=
                        (weeks[weeks.length - 1]?.weekIndex ?? 1)
                      }
                      onClick={() =>
                        setSelectedWeekIndex((w) =>
                          Math.min(
                            weeks[weeks.length - 1]?.weekIndex ?? w,
                            w + 1,
                          ),
                        )
                      }
                      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Running Progress Readout + Accent Bar */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                    <span>
                      <strong className="text-foreground">
                        {completedRunCount}
                      </strong>{" "}
                      dari {weekRunSessions.length} sesi lari selesai
                    </span>
                    <span>
                      <strong className="text-foreground">
                        {weekCompletedKm}
                      </strong>{" "}
                      dari {activeWeek.targetKm} km
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2 w-full overflow-hidden rounded-full bg-surface-3"
                  >
                    <div
                      style={{ width: `${weekPct}%` }}
                      className="h-full rounded-full bg-accent transition-all"
                    />
                  </div>
                </div>

                {/* 7-Day Glance Strip */}
                <div className="grid grid-cols-7 gap-1 pt-1 sm:gap-2">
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
                            ? "border-accent bg-accent/10"
                            : "border-border/70 bg-surface-2/50"
                        }`}
                      >
                        <span className="text-[10px] font-semibold text-muted uppercase">
                          {getShortDayLabelId(day.dow)}
                        </span>
                        <span
                          className={`mt-0.5 text-xs font-bold tabular-nums ${
                            day.isToday ? "text-accent" : "text-foreground"
                          }`}
                        >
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

                {/* Intensity Filter Pills (dim non-matching rows) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(
                    [
                      { id: "all", label: `Semua (${filterCounts.all})` },
                      {
                        id: "easy",
                        label: `Lari Santai (${filterCounts.easy})`,
                      },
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
                              label: `Kekuatan & Mobilitas (${filterCounts.support})`,
                            },
                          ]
                        : []),
                      {
                        id: "rest",
                        label: `Istirahat (${filterCounts.rest})`,
                      },
                    ] as const
                  ).map((item) => {
                    const active = weekFilter === item.id;
                    return (
                      <ChoicePill
                        key={item.id}
                        active={active}
                        size="sm"
                        onClick={() => setWeekFilter(item.id)}
                      >
                        {item.label}
                      </ChoicePill>
                    );
                  })}
                </div>
              </div>

              {/* Editorial 7-Day Agenda List (hairline divided rows; today highlighted with accent frame) */}
              <div className="divide-y divide-border border-y border-border">
                {sevenDayGroups.map((day) => {
                  const isDimmed = !matchesWeekFilter(day);

                  if (
                    !day.primarySession ||
                    day.primarySession.type === "rest"
                  ) {
                    const dateLabel = `${getShortDayLabelId(day.dow)}, ${formatIsoDateShortId(day.date)}`;
                    return (
                      <div
                        key={day.date}
                        className={`flex items-center justify-between gap-3 py-3.5 text-xs transition-opacity ${
                          isDimmed ? "opacity-35" : ""
                        } ${
                          day.isToday
                            ? "my-1.5 rounded-2xl border border-accent bg-accent/5 px-4 ring-1 ring-accent/20"
                            : "px-2"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <Coffee
                            className="h-4 w-4 shrink-0 text-muted"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="block font-semibold text-foreground sm:inline">
                              Hari Istirahat &amp; Pemulihan
                            </span>
                            <span className="block text-muted tabular-nums sm:ml-2 sm:inline">
                              {dateLabel}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                          {day.isToday ? (
                            <StickerChip variant="volt" size="sm">
                              Hari Ini
                            </StickerChip>
                          ) : null}
                          <span className="rounded-lg bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                            Libur
                          </span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={day.primarySession.id}
                      className={day.isToday ? "py-2" : ""}
                    >
                      <SessionCard
                        session={day.primarySession}
                        isToday={day.isToday}
                        companionSessions={day.companionSessions}
                        hrBySessionId={hrBySessionId}
                        appearance="row"
                        dimmed={isDimmed}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Unified Multi-Month & Agenda Calendar (FR-62) */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                    {formatMonthYearId(monthCursor.year, monthCursor.month0)}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Ketuk tanggal untuk melihat sesi rencana, aktivitas selesai,
                    atau jadwal lomba.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Bulan sebelumnya"
                    onClick={() => shiftMonth(-1)}
                    className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Bulan berikutnya"
                    onClick={() => shiftMonth(1)}
                    className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: "Semua" },
                    { key: "planned", label: "Sesi Rencana" },
                    { key: "completed", label: "Aktivitas Selesai" },
                    { key: "races", label: "Lomba" },
                  ] as const
                ).map((item) => (
                  <ChoicePill
                    key={item.key}
                    active={calendarFilter === item.key}
                    tone="accent"
                    onClick={() => setCalendarFilter(item.key)}
                  >
                    <span>{item.label}</span>
                  </ChoicePill>
                ))}
              </div>

              {viewMode === "month" ? (
                <>
                  <div className="space-y-2 border-y border-border py-4">
                    <div className="grid grid-cols-7 gap-1 text-center">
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
                        const nonRest = cell.sessions.filter(
                          (s) => s.type !== "rest",
                        );
                        const dayActs =
                          integratedMonth.activitiesByDate.get(cell.date) ?? [];
                        const dayRaces =
                          integratedMonth.racesByDate.get(cell.date) ?? [];
                        const hasCompleted =
                          nonRest.some((s) => s.status === "completed") ||
                          dayActs.length > 0;
                        const matchesFilter =
                          calendarFilter === "all" ||
                          (calendarFilter === "planned" &&
                            nonRest.some((s) => s.status !== "completed")) ||
                          (calendarFilter === "completed" && hasCompleted) ||
                          (calendarFilter === "races" && dayRaces.length > 0);

                        return (
                          <button
                            key={cell.date}
                            type="button"
                            onClick={() => setSelectedDate(cell.date)}
                            aria-pressed={isSelected}
                            aria-label={`${formatIsoDateShortId(cell.date)}${nonRest.length > 0 ? `, ${nonRest.length} sesi` : ""}${dayRaces.length > 0 ? ", hari lomba" : ""}`}
                            className={`flex min-h-[58px] cursor-pointer flex-col items-center justify-between rounded-xl border p-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                              isSelected
                                ? "border-accent bg-surface-2 shadow-xs"
                                : dayRaces.length > 0
                                  ? "border-volt/60 bg-volt/10"
                                  : cell.isToday
                                    ? "border-accent/50 bg-accent/5"
                                    : "border-transparent hover:bg-surface-2"
                            } ${!cell.inCurrentMonth || !matchesFilter ? "opacity-35" : ""}`}
                          >
                            <div className="flex w-full items-center justify-between gap-0.5">
                              <span
                                className={`text-xs font-bold tabular-nums ${
                                  cell.isToday
                                    ? "rounded-full bg-accent px-1.5 py-0.5 text-on-accent"
                                    : "text-foreground"
                                }`}
                              >
                                {dayNum}
                              </span>
                              {dayRaces.length > 0 ? (
                                <Trophy
                                  className="h-3 w-3 shrink-0 text-accent"
                                  aria-hidden="true"
                                />
                              ) : hasCompleted ? (
                                <CheckCircle2
                                  className="h-3 w-3 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>

                            <div className="flex items-center gap-0.5">
                              {nonRest.slice(0, 3).map((s) => (
                                <span
                                  key={s.id}
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[SESSION_TYPE_ZONE_VARIANT[s.type]]}`}
                                />
                              ))}
                              {dayActs.some((a) => !a.isMatched) && (
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 rounded-full border border-accent bg-transparent"
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2
                          className="h-3 w-3 text-zone-easy-strong dark:text-zone-easy"
                          aria-hidden="true"
                        />
                        Selesai / Terekam
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Trophy
                          className="h-3 w-3 text-accent"
                          aria-hidden="true"
                        />
                        Hari Lomba
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${DOT_CLASS.easy}`}
                        />
                        Lari Santai
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${DOT_CLASS.steady}`}
                        />
                        Lari Panjang
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${DOT_CLASS.tempo}`}
                        />
                        Tempo &amp; Cepat
                      </span>
                    </div>
                  </div>

                  {/* Weekly Km Summary Rows across the month */}
                  {integratedMonth.weekRowSummaries.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted">
                        Ringkasan Jarak Mingguan Bulan Ini
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {integratedMonth.weekRowSummaries.map((wSum) => (
                          <div
                            key={wSum.weekStartIso}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground">
                                {wSum.planWeekIndex
                                  ? `Minggu ${wSum.planWeekIndex}`
                                  : `${formatIsoDateShortId(wSum.weekStartIso)}`}
                                {wSum.isCutback ? " · Pemulihan" : ""}
                                {wSum.phase === "taper" ? " · Taper" : ""}
                              </p>
                              <p className="text-[11px] text-muted">
                                {wSum.completedSessionCount}/
                                {wSum.totalActiveSessionCount} sesi selesai
                                {wSum.unmatchedRunCount > 0
                                  ? ` + ${wSum.unmatchedRunCount} aktivitas tambahan`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 font-bold text-accent tabular-nums">
                              {wSum.completedKm.toFixed(1).replace(".", ",")} /{" "}
                              {wSum.plannedKm.toFixed(1).replace(".", ",")} km
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <section aria-live="polite" className="space-y-3">
                    <h3 className="text-sm font-bold text-foreground">
                      Jadwal {formatIsoDateShortId(selectedDate)}
                    </h3>

                    {selectedDayRaces.map((r) => (
                      <Link
                        key={`${r.dateIso}-${r.title}`}
                        href="/plan/races"
                        className="flex items-center justify-between gap-3 rounded-xl border border-volt/50 bg-volt/10 p-3.5 transition-colors hover:bg-volt/15"
                      >
                        <div className="flex items-center gap-2.5">
                          <Flag
                            className="h-4 w-4 text-accent"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-sm font-bold text-foreground">
                              {r.title}
                            </p>
                            <p className="text-xs text-muted">
                              {r.priorityLabel} · {r.distanceKm} km
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 text-accent"
                          aria-hidden="true"
                        />
                      </Link>
                    ))}

                    {selectedDaySessions.length > 0 ? (
                      selectedDaySessions.map((session) => (
                        <SessionCard
                          key={session.id}
                          session={session}
                          isToday={session.date === todayIso}
                          hrBySessionId={hrBySessionId}
                          appearance="card"
                        />
                      ))
                    ) : selectedDayActivities.length === 0 &&
                      selectedDayRaces.length === 0 ? (
                      <p className="rounded-xl bg-surface-2 p-4 text-sm text-muted">
                        {copy.emptyDay}
                      </p>
                    ) : null}

                    {selectedDayActivities
                      .filter((a) => !a.isMatched)
                      .map((act) => (
                        <Link
                          key={act.activityId}
                          href={`/progress/compare?a=${act.activityId}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3.5 transition-colors hover:border-border-strong"
                        >
                          <div className="flex items-center gap-2.5">
                            <Watch
                              className="h-4 w-4 text-accent"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-bold text-foreground">
                                Aktivitas {act.sourceLabel} ·{" "}
                                {act.distanceKm.toFixed(1).replace(".", ",")} km
                              </p>
                              <p className="text-xs text-muted">
                                {act.durationLabel} · {act.paceLabel}
                                {act.avgHr ? ` · ${act.avgHr} bpm` : ""}
                              </p>
                            </div>
                          </div>
                          <ArrowRight
                            className="h-4 w-4 text-muted"
                            aria-hidden="true"
                          />
                        </Link>
                      ))}
                  </section>
                </>
              ) : (
                <section
                  aria-label="Agenda kronologis bulan ini"
                  className="divide-y divide-border rounded-2xl border border-border bg-surface"
                >
                  {integratedMonth.agendaEntries
                    .filter((entry) => {
                      if (calendarFilter === "all") return true;
                      if (calendarFilter === "planned") {
                        return entry.kind === "session" && !entry.isCompleted;
                      }
                      if (calendarFilter === "completed") {
                        return entry.isCompleted;
                      }
                      return entry.isRace;
                    })
                    .map((entry, idx) => (
                      <Link
                        key={`${entry.dateIso}-${entry.title}-${idx}`}
                        href={entry.href}
                        className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-sans text-xs font-semibold text-muted tabular-nums">
                              {formatIsoDateShortId(entry.dateIso)}
                            </span>
                            <StickerChip
                              variant={
                                entry.isRace
                                  ? "volt"
                                  : entry.isCompleted
                                    ? "easy"
                                    : entry.isHard
                                      ? "tempo"
                                      : "outline"
                              }
                              size="sm"
                            >
                              {entry.statusTag}
                            </StickerChip>
                          </div>
                          <p className="truncate font-sans text-sm font-bold text-foreground">
                            {entry.title}
                          </p>
                          <p className="font-sans text-xs text-muted">
                            {entry.subtitle}
                          </p>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-muted"
                          aria-hidden="true"
                        />
                      </Link>
                    ))}
                </section>
              )}
            </div>
          )}
        </div>

        {/* Right Side Panel (moves below agenda on mobile) */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Focal Countdown Card */}
          <BentoCard variant="accent" className="space-y-4 p-5">
            {raceDate ? (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-accent">
                    Lomba Utama
                  </p>
                  <p className="text-base font-bold text-foreground">
                    {goalMeta?.eventName ||
                      formatDistanceLabelKm(goalMeta?.distanceM)}{" "}
                    · {formatIsoDateShortId(raceDate)}
                  </p>
                </div>

                <div>
                  <p className="text-5xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {raceDaysRemaining !== null && raceDaysRemaining >= 0
                      ? raceDaysRemaining
                      : 0}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {raceDaysRemaining === 0
                      ? "Hari lomba tiba!"
                      : raceDaysRemaining && raceDaysRemaining > 0
                        ? `hari lagi. Kamu ada di Minggu ${activeWeek?.weekIndex ?? 1} dari ${weeks.length}.`
                        : `Hari lomba terlewati. Kamu ada di Minggu ${activeWeek?.weekIndex ?? 1} dari ${weeks.length}.`}
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-accent">
                  Blok Latihan Terstruktur
                </p>
                <p className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {weeks.length} minggu
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  Aktif sampai{" "}
                  {goalMeta
                    ? formatIsoDateShortId(goalMeta.planEndDate)
                    : "akhir blok"}
                  . Kamu ada di Minggu {activeWeek?.weekIndex ?? 1} dari{" "}
                  {weeks.length}.
                </p>
              </div>
            )}

            <Link href="/plan/races" className="block pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-[44px] w-full justify-between"
              >
                <span>Countdown &amp; Persiapan Lomba</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>

            {/* Dynamic N-Week Progression Strip */}
            {weeks.length > 0 ? (
              <div className="space-y-2 pt-1">
                <div
                  className="flex items-center gap-1"
                  aria-label={`Posisi minggu ${activeWeek?.weekIndex ?? 1} dari ${weeks.length}`}
                >
                  {weeks.map((wk) => {
                    const isCurrent = wk.weekIndex === activeWeek?.weekIndex;
                    const isPast =
                      activeWeek !== null &&
                      wk.weekIndex < activeWeek.weekIndex;
                    return (
                      <button
                        key={wk.id}
                        type="button"
                        onClick={() => {
                          setViewMode("week");
                          setSelectedWeekIndex(wk.weekIndex);
                        }}
                        title={`Minggu ${wk.weekIndex} · ${PHASE_LABELS[wk.phase]}`}
                        aria-label={`Minggu ${wk.weekIndex}`}
                        className="group flex h-11 flex-1 cursor-pointer items-center rounded-md focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                      >
                        <span
                          className={`h-2.5 w-full rounded-full transition-colors ${
                            isCurrent
                              ? "bg-accent"
                              : isPast
                                ? "bg-foreground/30 group-hover:bg-foreground/50"
                                : "bg-surface-3 group-hover:bg-border-strong/50"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs leading-relaxed text-muted">
                  {roadmapText}
                </p>
              </div>
            ) : null}
          </BentoCard>

          {/* Ringkasan Minggu Ini (hairline rows, zero nested cards) */}
          {activeWeek ? (
            <TelemetrySection
              title="Ringkasan minggu ini"
              className="space-y-3 pt-5"
            >
              <MetricRowList
                size="sm"
                className="text-xs"
                rows={[
                  {
                    id: "targetKm",
                    label: "Target jarak lari",
                    value: `${activeWeek.targetKm} km`,
                  },
                  {
                    id: "runCount",
                    label: "Sesi lari",
                    value: `${weekRunSessions.length} sesi`,
                  },
                  {
                    id: "supportCount",
                    label: "Sesi pendukung",
                    value: `${weekSupportSummary.count} (${weekSupportSummary.labelText})`,
                  },
                  {
                    id: "restCount",
                    label: "Hari istirahat",
                    value: filterCounts.rest,
                  },
                  ...(activeWeek.targetElevationM &&
                  activeWeek.targetElevationM > 0
                    ? [
                        {
                          id: "elevation",
                          label: "Total Tanjakan",
                          value: `+${activeWeek.targetElevationM.toLocaleString("id-ID")} m`,
                        },
                      ]
                    : []),
                ]}
              />
            </TelemetrySection>
          ) : null}

          {/* Multi-Race Management Summary */}
          {goalMeta ? (
            <TelemetrySection
              title="Kelola Lomba Utama & Multi-Race"
              subtitle="Lomba Utama menentukan seluruh jadwal latihanmu."
              className="space-y-3 pt-5"
            >
              <div className="divide-y divide-border text-xs">
                <div className="py-2.5">
                  <p className="font-semibold text-foreground">
                    {goalMeta.eventName ||
                      formatDistanceLabelKm(goalMeta.distanceM)}
                  </p>
                  <p className="mt-0.5 text-muted tabular-nums">
                    {raceDate
                      ? `${formatIsoDateShortId(raceDate)} · Lomba Utama`
                      : "Blok latihan tanpa tanggal lomba"}
                  </p>
                </div>
                {goalMeta.secondaryRaces.map((r) => (
                  <div key={r.id} className="py-2.5">
                    <p className="font-semibold text-foreground">{r.name}</p>
                    <p className="mt-0.5 text-muted tabular-nums">
                      {formatIsoDateShortId(r.date)} ·{" "}
                      {Math.round((r.distanceM / 1000) * 10) / 10} km ·{" "}
                      {r.priority === "tune_up"
                        ? "Lomba Uji Coba"
                        : "Lomba Santai"}
                    </p>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRaceSheetOpen(true)}
                className="min-h-[44px] w-full"
              >
                Kelola &amp; Tambah Lomba
              </Button>
            </TelemetrySection>
          ) : null}

          {/* Cancel Plan Trigger */}
          <TelemetrySection
            title="Batalkan rencana latihan"
            subtitle="Rencana dan target aktif akan diarsipkan. Semua catatan lari, aktivitas jam tangan, dan progresmu tetap tersimpan."
            className="space-y-3 pt-5"
          >
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setCancelSheetOpen(true)}
              className="min-h-[44px] w-full"
            >
              Batalkan Rencana Latihan
            </Button>
          </TelemetrySection>
        </aside>
      </div>

      {/* Multi-Race Sheet */}
      {goalMeta ? (
        <Sheet
          open={raceSheetOpen}
          onOpenChange={setRaceSheetOpen}
          title="Kelola Lomba Utama & Sisipan"
        >
          <div className="space-y-5">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Trophy className="h-5 w-5 text-accent" aria-hidden="true" />
                <span>Kelola Lomba Utama &amp; Multi-Race</span>
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Tiket lomba yang dibeli duluan tidak harus selamanya menjadi
                Lomba Utama. Kamu bisa menambah lomba uji coba, mengubah Lomba
                Sisipan menjadi Lomba Utama, atau menambah tiket puncak baru
                tanpa menghapus sesi latihan yang sudah selesai.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-accent">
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
                className="min-h-[44px] px-3 text-xs"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                <span>{raceDate ? "Edit Target" : "Ubah ke Versi Lomba"}</span>
              </Button>
            </div>

            {goalMeta.secondaryRaces.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-muted">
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
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-40"
                        >
                          {secPromotingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Crown
                              className="h-3.5 w-3.5 text-accent"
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
                          className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-danger focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-40"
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
                  <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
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
                    className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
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
                    className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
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
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-accent"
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

      {/* Edit Goal Sheet */}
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

      {/* Cancel Plan Confirmation Sheet */}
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
