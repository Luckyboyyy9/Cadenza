"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  Flame,
  Gauge,
  HeartPulse,
  Loader2,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Watch,
} from "lucide-react";
import {
  FEELING_OPTIONS,
  formatDurationMinutesId,
  formatIsoDateLongId,
  formatIsoDateShortId,
  formatKmId,
  formatMetersAsKmId,
  formatPaceWindowId,
  getFullDayLabelId,
  PHASE_LABELS,
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  SESSION_TYPE_ZONE_VARIANT,
  TRAINING_UI_COPY,
} from "@/lib/i18n/training-ui";
import { isRunningSessionType } from "@/lib/training/dashboard";
import { addDaysIso, getDayOfWeekIso } from "@/lib/training/date";
import type { ActivityTelemetrySummary } from "@/lib/training/match";
import {
  buildSessionAutoReview,
  formatPaceSecPerKmId,
} from "@/lib/training/progress";
import { INTEGRATIONS_UI_COPY } from "@/lib/i18n/integrations";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import { enqueueOfflineMutation } from "@/lib/pwa/offline-db";
import { usePwa } from "@/components/pwa/pwa-provider";
import type { SessionDetailBundle } from "@/services/plan-view.service";
import type { CurrentDomicileWeather } from "@/services/weather.service";
import type { FeelingRating, HeartRateRange } from "@/types/training";
import {
  logSessionManualAction,
  quickCompleteAction,
  rescheduleSessionAction,
  skipSessionAction,
  swapSessionsAction,
} from "@/app/(app)/plan/[sessionId]/actions";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { DatePicker } from "@/components/ui/date-picker";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { TelemetrySection } from "@/components/ui/telemetry-section";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";
import { IntensityBar } from "./intensity-bar";
import { StepList } from "./step-list";
import { ActivityImportSheet } from "@/components/integrations/activity-import-sheet";
import { CoachExplainCard } from "@/components/coach/coach-explain-card";
import { QuickQuestionsCard } from "@/components/coach/quick-questions-card";
import { SessionExercisesSection } from "@/components/exercises/session-exercises-section";
import { RaceDayPlannerCard } from "./race-day-planner-card";
import { TropicalPaceCalculator } from "./tropical-pace-calculator";

interface SessionDetailViewProps {
  userId: string;
  bundle: SessionDetailBundle;
  hrTarget?: HeartRateRange | null;
  predictedExpectedS?: number | null;
  intervalsConnected?: boolean;
  currentWeather?: CurrentDomicileWeather | null;
  initialOpenLog?: boolean;
}

export function SessionDetailView({
  userId,
  bundle,
  hrTarget = null,
  predictedExpectedS = null,
  intervalsConnected = false,
  currentWeather = null,
  initialOpenLog = false,
}: SessionDetailViewProps) {
  const router = useRouter();
  const { isOnline } = usePwa();
  const copy = TRAINING_UI_COPY.detail;
  const {
    session,
    week,
    plan,
    swapCandidates,
    restDayDates,
    logs,
    matchedActivity,
  } = bundle;

  const [optimisticStatus, setOptimisticStatus] = React.useState(
    session.status,
  );
  const [optimisticLogs, setOptimisticLogs] = React.useState(logs);

  const [isBusy, setIsBusy] = React.useState(false);
  const [errorBanner, setErrorBanner] = React.useState("");

  // Drawer states
  const [logOpen, setLogOpen] = React.useState(initialOpenLog);
  const [moveOpen, setMoveOpen] = React.useState(false);
  const [swapOpen, setSwapOpen] = React.useState(false);
  const [skipOpen, setSkipOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [lapTab, setLapTab] = React.useState<"laps" | "km">("laps");

  // Manual log form state
  const defaultDistKm =
    session.plannedDistanceM && session.plannedDistanceM > 0
      ? Math.round((session.plannedDistanceM / 1000) * 10) / 10
      : 5;
  const defaultDurMin =
    session.plannedDurationS && session.plannedDurationS > 0
      ? Math.max(1, Math.round(session.plannedDurationS / 60))
      : 30;

  const [actualDistanceKm, setActualDistanceKm] = React.useState(defaultDistKm);
  const [actualDurationMin, setActualDurationMin] =
    React.useState(defaultDurMin);
  const [rpe, setRpe] = React.useState<number>(session.targetRpe ?? 5);
  const [feeling, setFeeling] = React.useState<FeelingRating>("good");
  const [notes, setNotes] = React.useState("");

  // Reschedule / swap state
  const [targetDate, setTargetDate] = React.useState(session.date);
  const [swapTargetId, setSwapTargetId] = React.useState(
    swapCandidates[0]?.id ?? (restDayDates[0] ? `rest:${restDayDates[0]}` : ""),
  );

  const dow = getDayOfWeekIso(session.date);
  const dateLabel = `${getFullDayLabelId(dow)}, ${formatIsoDateLongId(session.date)}`;
  const isCompleted = optimisticStatus === "completed";
  const isRace = session.type === "race";
  const isRunSession = isRunningSessionType(session.type);

  const effortTone =
    !session.targetRpe || session.targetRpe <= 4
      ? "Santai"
      : session.targetRpe <= 6
        ? "Menengah"
        : session.targetRpe <= 8
          ? "Kuat"
          : "Maksimal";

  const enqueueQuickCompleteOffline = async () => {
    await enqueueOfflineMutation({
      id: `qc-${session.id}-${Date.now()}`,
      userId,
      type: "quick_complete",
      sessionId: session.id,
      clientUpdatedAt: new Date().toISOString(),
    });
    setOptimisticStatus("completed");
    toast.success(PWA_UI_COPY.sessionOffline.queuedComplete);
  };

  const handleQuickComplete = async () => {
    if (isBusy) return;
    setErrorBanner("");
    setIsBusy(true);
    try {
      if (!isOnline) {
        await enqueueQuickCompleteOffline();
        return;
      }
      const res = await quickCompleteAction(session.id);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setOptimisticStatus("completed");
      toast.success(res.message);
      router.refresh();
    } catch {
      await enqueueQuickCompleteOffline();
    } finally {
      setIsBusy(false);
    }
  };

  const enqueueManualLogOffline = async () => {
    const nowIso = new Date().toISOString();
    await enqueueOfflineMutation({
      id: `log-${session.id}-${Date.now()}`,
      userId,
      type: "manual_log",
      sessionId: session.id,
      payload: {
        actualDistanceKm,
        actualDurationMin,
        rpe,
        feeling,
        notes,
      },
      clientUpdatedAt: nowIso,
    });
    setOptimisticStatus("completed");
    setOptimisticLogs((prev) => [
      {
        id: `offline-${Date.now()}`,
        actualDistanceM: Math.round(actualDistanceKm * 1000),
        actualDurationS: Math.round(actualDurationMin * 60),
        rpe,
        feeling,
        notes: notes || null,
        source: "offline_queue",
        createdAt: nowIso,
      },
      ...prev,
    ]);
    setLogOpen(false);
    toast.success(PWA_UI_COPY.sessionOffline.queuedManualLog);
  };

  const handleManualLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorBanner("");
    setIsBusy(true);
    try {
      if (!isOnline) {
        await enqueueManualLogOffline();
        return;
      }
      const res = await logSessionManualAction(session.id, {
        actualDistanceKm,
        actualDurationMin,
        rpe,
        feeling,
        notes,
      });
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setOptimisticStatus("completed");
      setLogOpen(false);
      toast.success(res.message);
      router.refresh();
    } catch {
      await enqueueManualLogOffline();
    } finally {
      setIsBusy(false);
    }
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (!isOnline) {
      setErrorBanner(PWA_UI_COPY.sessionOffline.moveRequiresOnline);
      setMoveOpen(false);
      return;
    }
    setErrorBanner("");
    setIsBusy(true);
    try {
      const res = await rescheduleSessionAction(session.id, targetDate);
      if (!res.ok) {
        setErrorBanner(res.error);
        setMoveOpen(false);
        return;
      }
      setMoveOpen(false);
      toast.success(res.message);
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleSwapSubmit = async () => {
    if (isBusy || !swapTargetId) return;
    if (!isOnline) {
      setErrorBanner(PWA_UI_COPY.sessionOffline.moveRequiresOnline);
      setSwapOpen(false);
      return;
    }
    setErrorBanner("");
    setIsBusy(true);
    try {
      const res = swapTargetId.startsWith("rest:")
        ? await rescheduleSessionAction(session.id, swapTargetId.slice(5))
        : await swapSessionsAction(session.id, swapTargetId);
      if (!res.ok) {
        setErrorBanner(res.error);
        setSwapOpen(false);
        return;
      }
      setSwapOpen(false);
      toast.success(res.message);
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const enqueueSkipOffline = async () => {
    await enqueueOfflineMutation({
      id: `skip-${session.id}-${Date.now()}`,
      userId,
      type: "skip_session",
      sessionId: session.id,
      clientUpdatedAt: new Date().toISOString(),
    });
    setOptimisticStatus("skipped");
    setSkipOpen(false);
    toast.success(PWA_UI_COPY.sessionOffline.queuedSkip);
  };

  const handleSkipConfirm = async () => {
    if (isBusy) return;
    setErrorBanner("");
    setIsBusy(true);
    try {
      if (!isOnline) {
        await enqueueSkipOffline();
        return;
      }
      const res = await skipSessionAction(session.id);
      if (!res.ok) {
        setErrorBanner(res.error);
        setSkipOpen(false);
        return;
      }
      setOptimisticStatus("skipped");
      setSkipOpen(false);
      toast.success(res.message);
      router.refresh();
    } catch {
      await enqueueSkipOffline();
    } finally {
      setIsBusy(false);
    }
  };

  const coachCards = (
    <>
      {/* Phase 5.2 Coach Explanation (Firewall-protected LLM / Template + DB cache) */}
      <CoachExplainCard
        sessionId={session.id}
        initialPurpose={session.purpose}
        initialCoachNote={session.coachNote ?? null}
        initialTips={session.tips ?? []}
      />

      {/* FR-47 Preset Coach Quick Questions */}
      <QuickQuestionsCard sessionId={session.id} />
    </>
  );

  return (
    <div className="space-y-4">
      <Toaster />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/plan"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{copy.backToPlan}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {week ? (
            <span className="inline-flex min-h-[28px] items-center rounded-full border border-border bg-surface px-3 py-0.5 font-mono text-xs font-semibold text-muted">
              {PHASE_LABELS[week.phase]} · Minggu {week.weekIndex}
            </span>
          ) : null}
          <StickerChip
            variant={
              isCompleted
                ? "easy"
                : optimisticStatus === "skipped"
                  ? "rest"
                  : "default"
            }
          >
            {SESSION_STATUS_LABELS[optimisticStatus]}
          </StickerChip>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/35 bg-surface p-4 text-xs font-medium text-foreground shadow-sm"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-danger"
            aria-hidden="true"
          />
          <span>{errorBanner}</span>
        </div>
      ) : null}

      {/* 2-Column Editorial Fajar Telemetri Layout */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Main Session Hero */}
          <HeroSpotlight aria-label="Ringkasan sesi" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StickerChip variant={SESSION_TYPE_ZONE_VARIANT[session.type]}>
                {SESSION_TYPE_LABELS[session.type]}
              </StickerChip>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 font-mono text-xs font-semibold text-muted tabular-nums">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {dateLabel}
                  {session.movedFrom
                    ? ` (dipindah dari ${formatIsoDateShortId(session.movedFrom)})`
                    : ""}
                </span>
              </span>
            </div>

            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {session.title}
              </h2>
              {session.plannedDistanceM || session.plannedDurationS ? (
                <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5 font-mono tabular-nums">
                  {session.plannedDistanceM && session.plannedDistanceM > 0 ? (
                    <span className="font-display text-5xl leading-[0.95] font-extrabold tracking-tighter text-foreground sm:text-6xl">
                      {formatMetersAsKmId(session.plannedDistanceM)}
                    </span>
                  ) : null}
                  {session.plannedDurationS && session.plannedDurationS > 0 ? (
                    <span className="inline-flex items-center rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted">
                      {formatDurationMinutesId(session.plannedDurationS)}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div
              className={`grid gap-x-8 gap-y-5 border-t border-border pt-5 ${
                hrTarget && session.targetPaceLowS !== null
                  ? "grid-cols-1 sm:grid-cols-3"
                  : hrTarget || session.targetPaceLowS !== null
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1"
              }`}
            >
              {hrTarget ? (
                <div className="flex flex-col justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <HeartPulse
                      className="h-3.5 w-3.5 text-accent"
                      aria-hidden="true"
                    />
                    <span>Heart Rate</span>
                  </span>
                  <div>
                    <span className="block text-xl font-extrabold text-foreground tabular-nums">
                      {hrTarget.minBpm}–{hrTarget.maxBpm}
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px] font-medium text-muted">
                      Zona {hrTarget.zoneNumber} · bpm
                    </span>
                  </div>
                </div>
              ) : null}
              {session.targetPaceLowS !== null ? (
                <div className="flex flex-col justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <Gauge
                      className="h-3.5 w-3.5 text-accent"
                      aria-hidden="true"
                    />
                    <span>{copy.paceTargetLabel}</span>
                  </span>
                  <div>
                    <span className="block text-xl font-extrabold text-foreground tabular-nums">
                      {formatPaceWindowId(
                        session.targetPaceLowS,
                        session.targetPaceHighS,
                      ).replace(" /km", "")}
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px] font-medium text-muted">
                      menit per kilometer
                    </span>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-col justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <Flame
                    className="h-3.5 w-3.5 text-accent"
                    aria-hidden="true"
                  />
                  <span>{copy.rpeTargetLabel}</span>
                </span>
                <div>
                  <span className="block text-xl font-extrabold text-foreground tabular-nums">
                    {session.targetRpe
                      ? `${session.targetRpe} / 10`
                      : "Fleksibel"}
                  </span>
                  <span className="mt-0.5 block font-mono text-[11px] font-medium text-muted">
                    {session.targetRpe
                      ? `Intensitas ${effortTone.toLowerCase()}`
                      : "Ikuti rasa tubuh"}
                  </span>
                </div>
              </div>
            </div>

            {session.type !== "rest" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted">
                    {copy.intensityTitle}
                  </span>
                  <span className="font-mono text-[10px] font-medium text-muted">
                    Distribusi usaha per segmen
                  </span>
                </div>
                <IntensityBar
                  sessionType={session.type}
                  structure={session.structure}
                />
              </div>
            ) : null}

            {session.structure.length > 0 ? (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold tracking-tight text-foreground">
                    {copy.stepsTitle}
                  </h3>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {session.structure.length} segmen
                  </span>
                </div>
                <StepList steps={session.structure} />
              </div>
            ) : null}

            {session.purpose ? (
              <CalloutNote
                tone="accent"
                title={copy.whyTitle}
                className="border-t border-border pt-3 pl-3.5"
              >
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {session.purpose}
                </p>
              </CalloutNote>
            ) : null}
          </HeroSpotlight>

          {/* FR-51 & FR-52: Race Day Planner & Trail/Ultra Nutrition + Gear + Altitude Guide */}
          {session.type === "race" ||
          (bundle.goal?.surface === "trail" && session.type === "long_run")
            ? (() => {
                const matchedSecondary =
                  session.type === "race"
                    ? bundle.goal?.secondaryRaces.find(
                        (r) => r.date === session.date,
                      )
                    : undefined;
                const effectiveSurface =
                  matchedSecondary?.surface ?? bundle.goal?.surface ?? "road";
                const effectiveElevationGain =
                  matchedSecondary?.elevationGainM ??
                  bundle.goal?.elevationGainM;
                const effectiveMaxAltitude =
                  matchedSecondary?.maxAltitudeM ?? bundle.goal?.maxAltitudeM;
                const effectiveTargetTime = matchedSecondary
                  ? null
                  : (bundle.goal?.targetTimeS ?? null);

                return (
                  <RaceDayPlannerCard
                    distanceM={
                      session.plannedDistanceM ??
                      bundle.goal?.distanceM ??
                      10_000
                    }
                    plannedDurationS={session.plannedDurationS ?? 3_600}
                    surface={effectiveSurface}
                    elevationGainM={effectiveElevationGain}
                    maxAltitudeM={effectiveMaxAltitude}
                    targetTimeS={effectiveTargetTime}
                    predictedExpectedS={
                      effectiveSurface === "road" ? predictedExpectedS : null
                    }
                    targetHr={hrTarget}
                    isHardRace={(session.targetRpe ?? 8) >= 6}
                  />
                );
              })()
            : null}

          {/* Matched Watch / Strava Activity Telemetry & Daily Review (wider left column on desktop) */}
          {matchedActivity
            ? (() => {
                const autoReview = buildSessionAutoReview({
                  sessionType: session.type,
                  plannedDistanceM: session.plannedDistanceM,
                  targetPaceLowS: session.targetPaceLowS,
                  targetPaceHighS: session.targetPaceHighS,
                  targetHr: hrTarget,
                  weatherContext: bundle.weatherContext,
                  activity: {
                    distanceM: matchedActivity.distanceM,
                    movingTimeS: matchedActivity.movingTimeS,
                    avgHr: matchedActivity.avgHr,
                    aerobicDecouplingPct: matchedActivity.aerobicDecouplingPct,
                    telemetry: matchedActivity.telemetry,
                  },
                });
                const verdictVariant =
                  autoReview.verdict === "on_target"
                    ? "easy"
                    : autoReview.verdict === "easy_drift" ||
                        autoReview.verdict === "incomplete"
                      ? "steady"
                      : "hard";

                const reviewBorderClass =
                  autoReview.verdict === "on_target"
                    ? "border-l-success-strong dark:border-l-success"
                    : autoReview.verdict === "easy_drift" ||
                        autoReview.verdict === "incomplete"
                      ? "border-l-warning-strong dark:border-l-warning"
                      : "border-l-danger";

                const actualKmNum =
                  Math.round((matchedActivity.distanceM / 1000) * 10) / 10;
                const plannedKmNum = (session.plannedDistanceM ?? 0) / 1000;
                const actualPaceSec =
                  matchedActivity.distanceM >= 300 &&
                  matchedActivity.movingTimeS > 0
                    ? Math.round(
                        matchedActivity.movingTimeS /
                          (matchedActivity.distanceM / 1000),
                      )
                    : null;

                return (
                  <BentoCard variant="inset" className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                          <Watch
                            className="h-4 w-4 text-accent"
                            aria-hidden="true"
                          />
                          Analisis Lari Harian
                        </span>
                        <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
                          {INTEGRATIONS_UI_COPY.providerLabels[
                            matchedActivity.provider
                          ] ?? matchedActivity.provider}
                        </span>
                      </div>
                      <StickerChip
                        variant={verdictVariant}
                        className="px-2 py-0.5 text-[10px]"
                      >
                        {autoReview.verdictBadge}
                      </StickerChip>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl border border-l-4 border-border border-l-accent bg-accent/10 px-3 py-2.5">
                        <p className="text-[11px] font-semibold text-accent">
                          Jarak Aktual
                        </p>
                        <p className="mt-0.5 font-mono text-base font-extrabold text-foreground tabular-nums">
                          {actualKmNum.toFixed(1).replace(".", ",")} km
                        </p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {plannedKmNum > 0
                            ? `Target ${plannedKmNum.toFixed(1).replace(".", ",")} km · `
                            : ""}
                          {formatDurationMinutesId(matchedActivity.movingTimeS)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-l-4 border-border border-l-zone-easy-strong bg-zone-easy/10 px-3 py-2.5 dark:border-l-zone-easy">
                        <p className="text-[11px] font-semibold text-zone-easy-strong dark:text-zone-easy">
                          Average Pace
                        </p>
                        <p className="mt-0.5 font-mono text-base font-extrabold text-foreground tabular-nums">
                          {actualPaceSec
                            ? formatPaceSecPerKmId(actualPaceSec)
                            : "—"}
                        </p>
                        <p className="text-[11px] text-muted">
                          Keseluruhan sesi
                        </p>
                      </div>

                      <div className="rounded-xl border border-l-4 border-border border-l-zone-tempo-strong bg-zone-tempo/10 px-3 py-2.5 dark:border-l-zone-tempo">
                        <p className="text-[11px] font-semibold text-zone-tempo-strong dark:text-zone-tempo">
                          Average Heart Rate
                        </p>
                        <p className="mt-0.5 font-mono text-base font-extrabold text-foreground tabular-nums">
                          {matchedActivity.avgHr
                            ? `${matchedActivity.avgHr} bpm`
                            : "—"}
                        </p>
                        {hrTarget ? (
                          <p className="text-[11px] text-muted tabular-nums">
                            Target {hrTarget.minBpm}–{hrTarget.maxBpm} bpm
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div
                      className={`space-y-3 rounded-xl border border-l-4 border-border ${reviewBorderClass} bg-surface p-4 text-xs`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-foreground">
                          {autoReview.mainQuestion}
                        </p>
                        <span className="rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                          {autoReview.qualityVerdict}
                        </span>
                      </div>

                      <p className="leading-relaxed font-medium text-foreground">
                        {autoReview.qualitySummary}
                      </p>

                      {autoReview.highlights.length > 0 ? (
                        <ul className="grid grid-cols-1 gap-2 border-t border-border pt-3">
                          {autoReview.highlights.map((item, idx) => {
                            const toneStyles = [
                              {
                                border: "border-l-accent bg-accent/5",
                                dot: "bg-accent",
                                label: "Pace Kerja",
                                labelCls: "text-accent",
                              },
                              {
                                border: "border-l-secondary bg-secondary/5",
                                dot: "bg-secondary",
                                label: "Konsistensi",
                                labelCls: "text-secondary",
                              },
                              {
                                border:
                                  "border-l-zone-tempo-strong bg-zone-tempo/5 dark:border-l-zone-tempo",
                                dot: "bg-zone-tempo-strong dark:bg-zone-tempo",
                                label: "Zona Intensitas",
                                labelCls:
                                  "text-zone-tempo-strong dark:text-zone-tempo",
                              },
                              {
                                border:
                                  "border-l-zone-easy-strong bg-zone-easy/5 dark:border-l-zone-easy",
                                dot: "bg-zone-easy-strong dark:bg-zone-easy",
                                label: "Irama Langkah",
                                labelCls:
                                  "text-zone-easy-strong dark:text-zone-easy",
                              },
                            ];
                            const tone = toneStyles[idx % toneStyles.length];
                            return (
                              <li
                                key={idx}
                                className={`flex items-start gap-2.5 rounded-lg border border-l-2 border-border ${tone.border} px-3 py-2 text-[11px] leading-relaxed`}
                              >
                                <span
                                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone.dot}`}
                                  aria-hidden="true"
                                />
                                <span className="text-foreground">{item}</span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}

                      {autoReview.driftNote &&
                      autoReview.highlights.length === 0 ? (
                        <p className="leading-relaxed text-muted">
                          {autoReview.driftNote}
                        </p>
                      ) : null}

                      {bundle.similarComparison &&
                      bundle.similarComparison.direction !== "none" ? (
                        <p className="rounded-lg border-l-2 border-secondary bg-secondary/10 px-2.5 py-1.5 leading-relaxed font-medium text-secondary">
                          {bundle.similarComparison.summaryText}
                        </p>
                      ) : null}

                      <p className="rounded-lg border-l-2 border-accent bg-accent/10 px-3 py-2 leading-relaxed font-medium text-foreground">
                        <span className="font-bold text-accent">
                          Langkah berikutnya:{" "}
                        </span>
                        {autoReview.recommendation}
                      </p>
                    </div>

                    {matchedActivity.telemetry
                      ? (() => {
                          const tel: ActivityTelemetrySummary =
                            matchedActivity.telemetry;
                          const hasSummaryStats =
                            tel.avgCadenceSpm ||
                            tel.maxHr ||
                            tel.avgStrideM ||
                            tel.calories;
                          const zoneTimes = tel.hrZoneTimesSec ?? [];
                          const totalZoneSec = zoneTimes.reduce(
                            (sum, s) => sum + s,
                            0,
                          );
                          const maxZoneSec = zoneTimes
                            .slice(0, 5)
                            .reduce((max, s) => (s > max ? s : max), 0);
                          const hasLaps = (tel.laps?.length ?? 0) > 0;
                          const hasKm = (tel.kmSplits?.length ?? 0) > 0;
                          const activeLapMode =
                            lapTab === "laps" && hasLaps
                              ? "laps"
                              : hasKm
                                ? "km"
                                : "laps";

                          const workLaps = (tel.laps ?? []).filter(
                            (l) =>
                              l.paceSecPerKm > 0 &&
                              l.type !== "recovery" &&
                              l.distanceM >= 200,
                          );
                          const lapPool =
                            workLaps.length > 0
                              ? workLaps
                              : (tel.laps ?? []).filter(
                                  (l) => l.paceSecPerKm > 0,
                                );
                          const fastestLapNum =
                            lapPool.length > 0
                              ? lapPool.reduce((best, l) =>
                                  l.paceSecPerKm < best.paceSecPerKm ? l : best,
                                ).lapNumber
                              : null;
                          const hrLaps = (tel.laps ?? []).filter(
                            (l) => (l.avgHr ?? 0) > 0,
                          );
                          const peakHrLapNum =
                            hrLaps.length > 0
                              ? hrLaps.reduce((best, l) =>
                                  (l.avgHr ?? 0) > (best.avgHr ?? 0) ? l : best,
                                ).lapNumber
                              : null;

                          const kmPool = (tel.kmSplits ?? []).filter(
                            (s) => s.paceSecPerKm > 0 && s.distanceM >= 500,
                          );
                          const fastestKmLabel =
                            kmPool.length > 0
                              ? kmPool.reduce((best, s) =>
                                  s.paceSecPerKm < best.paceSecPerKm ? s : best,
                                ).kmLabel
                              : null;
                          const hrKmPool = (tel.kmSplits ?? []).filter(
                            (s) => (s.avgHr ?? 0) > 0,
                          );
                          const peakHrKmLabel =
                            hrKmPool.length > 0
                              ? hrKmPool.reduce((best, s) =>
                                  (s.avgHr ?? 0) > (best.avgHr ?? 0) ? s : best,
                                ).kmLabel
                              : null;

                          return (
                            <div className="space-y-3 pt-1">
                              {hasSummaryStats ? (
                                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs tabular-nums sm:grid-cols-4">
                                  {tel.avgCadenceSpm ? (
                                    <div className="rounded-lg bg-surface p-2.5">
                                      <dt className="text-[11px] text-muted">
                                        Cadence
                                      </dt>
                                      <dd className="mt-0.5 font-bold text-accent">
                                        {tel.avgCadenceSpm} spm
                                      </dd>
                                    </div>
                                  ) : null}
                                  {tel.maxHr ? (
                                    <div className="rounded-lg bg-surface p-2.5">
                                      <dt className="text-[11px] text-muted">
                                        Max Heart Rate
                                      </dt>
                                      <dd className="mt-0.5 font-bold text-zone-tempo-strong dark:text-zone-tempo">
                                        {tel.maxHr} bpm
                                      </dd>
                                    </div>
                                  ) : null}
                                  {tel.avgStrideM ? (
                                    <div className="rounded-lg bg-surface p-2.5">
                                      <dt className="text-[11px] text-muted">
                                        Stride
                                      </dt>
                                      <dd className="mt-0.5 font-bold text-zone-easy-strong dark:text-zone-easy">
                                        {tel.avgStrideM
                                          .toFixed(2)
                                          .replace(".", ",")}{" "}
                                        m
                                      </dd>
                                    </div>
                                  ) : null}
                                  {tel.calories ? (
                                    <div className="rounded-lg bg-surface p-2.5">
                                      <dt className="text-[11px] text-muted">
                                        Calories
                                      </dt>
                                      <dd className="mt-0.5 font-bold text-secondary">
                                        {tel.calories} kkal
                                      </dd>
                                    </div>
                                  ) : null}
                                </dl>
                              ) : null}

                              {totalZoneSec > 0 ? (
                                <div className="space-y-2 border-t border-border pt-3">
                                  <p className="text-[11px] font-semibold text-muted">
                                    Heart Rate Zones
                                  </p>
                                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-3">
                                    {zoneTimes.slice(0, 5).map((sec, idx) => {
                                      const pct = Math.round(
                                        (sec / totalZoneSec) * 100,
                                      );
                                      if (pct <= 0) return null;
                                      const cls =
                                        idx === 0
                                          ? "bg-muted/50"
                                          : idx === 1
                                            ? "bg-zone-easy-strong dark:bg-zone-easy"
                                            : idx === 2
                                              ? "bg-zone-steady-strong dark:bg-zone-steady"
                                              : idx === 3
                                                ? "bg-zone-tempo-strong dark:bg-zone-tempo"
                                                : "bg-zone-hard-strong dark:bg-zone-hard";
                                      return (
                                        <div
                                          key={idx}
                                          style={{ width: `${pct}%` }}
                                          className={cls}
                                          title={`Zona ${idx + 1}: ${pct}%`}
                                        />
                                      );
                                    })}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-muted tabular-nums">
                                    {zoneTimes.slice(0, 5).map((sec, idx) => {
                                      const pct = Math.round(
                                        (sec / totalZoneSec) * 100,
                                      );
                                      if (pct <= 0) return null;
                                      const isDominant =
                                        sec > 0 && sec === maxZoneSec;
                                      const dotCls =
                                        idx === 0
                                          ? "bg-muted/60"
                                          : idx === 1
                                            ? "bg-zone-easy-strong dark:bg-zone-easy"
                                            : idx === 2
                                              ? "bg-zone-steady-strong dark:bg-zone-steady"
                                              : idx === 3
                                                ? "bg-zone-tempo-strong dark:bg-zone-tempo"
                                                : "bg-zone-hard-strong dark:bg-zone-hard";
                                      return (
                                        <span
                                          key={idx}
                                          className={
                                            isDominant
                                              ? "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-foreground"
                                              : "inline-flex items-center gap-1.5"
                                          }
                                        >
                                          <span
                                            className={`h-2 w-2 rounded-full ${dotCls}`}
                                            aria-hidden="true"
                                          />
                                          Zona {idx + 1}:{" "}
                                          <strong className="text-foreground">
                                            {pct}%
                                          </strong>
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          );
                        })()
                      : null}
                  </BentoCard>
                );
              })()
            : coachCards}
        </div>

        <div className="space-y-6 lg:col-span-5">
          {/* Unified Action & Schedule Control Section */}
          <section className="space-y-3.5 border-t border-border pt-6 lg:border-t-0 lg:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                <h3 className="text-base font-bold tracking-tight text-foreground">
                  Aksi Sesi
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {matchedActivity ? (
                  <StickerChip variant="easy" size="sm" className="gap-1">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Terverifikasi Jam
                  </StickerChip>
                ) : isCompleted && isRunSession ? (
                  <StickerChip variant="steady" size="sm">
                    Klaim Manual · Belum Data Jam
                  </StickerChip>
                ) : null}
                <span className="font-mono text-[11px] font-semibold text-muted">
                  {SESSION_STATUS_LABELS[optimisticStatus]}
                </span>
              </div>
            </div>

            {intervalsConnected &&
            isRunSession &&
            !matchedActivity &&
            !isCompleted ? (
              <CalloutNote tone="accent">
                Garmin Connect (via Intervals.icu) terhubung: saat lari selesai,
                data otomatis masuk ke Cadenza dan menandai sesi ini tanpa perlu
                klik manual. Menandai manual tetap ditandai belum terverifikasi
                jam.
              </CalloutNote>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant={
                  isCompleted ||
                  (intervalsConnected && isRunSession && !matchedActivity)
                    ? "secondary"
                    : "primary"
                }
                size="sm"
                disabled={isBusy || isCompleted}
                onClick={handleQuickComplete}
                className="min-h-[44px] gap-1.5 px-3 text-xs whitespace-nowrap sm:text-sm"
              >
                {isBusy ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isCompleted
                    ? copy.alreadyCompleted
                    : intervalsConnected && isRunSession && !matchedActivity
                      ? "Tandai Manual"
                      : copy.markComplete}
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => setLogOpen(true)}
                className="min-h-[44px] gap-1.5 px-3 text-xs whitespace-nowrap sm:text-sm"
              >
                <ClipboardEdit
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{copy.manualLogBtn}</span>
              </Button>
            </div>

            {!isRace ? (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setMoveOpen(true)}
                  className="min-h-[44px] min-w-[100px] flex-1 gap-1.5 border border-border bg-surface-2 px-2.5 whitespace-nowrap hover:bg-surface-3"
                >
                  <CalendarClock
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{copy.moveBtn}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={
                    isBusy ||
                    (swapCandidates.length === 0 && restDayDates.length === 0)
                  }
                  onClick={() => setSwapOpen(true)}
                  className="min-h-[44px] min-w-[100px] flex-1 gap-1.5 border border-border bg-surface-2 px-2.5 whitespace-nowrap hover:bg-surface-3"
                >
                  <ArrowRightLeft
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{copy.swapBtn}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy || optimisticStatus === "skipped"}
                  onClick={() => setSkipOpen(true)}
                  className="min-h-[44px] min-w-[100px] flex-1 gap-1.5 border border-border bg-surface-2 px-2.5 whitespace-nowrap hover:bg-surface-3"
                >
                  <SkipForward
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{copy.skipBtn}</span>
                </Button>
              </div>
            ) : null}
          </section>

          {/* Watch Import Card (when session has not matched an activity yet) */}
          {!matchedActivity ? (
            <section className="space-y-3 border-t border-border pt-6">
              <div className="flex items-center gap-2">
                <Watch className="h-4 w-4 text-muted" aria-hidden="true" />
                <h3 className="text-base font-bold tracking-tight text-foreground">
                  Sinkronisasi Jam Tangan
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {copy.watchSyncNote}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setImportOpen(true)}
                className="min-h-[44px] w-full"
              >
                Impor File .FIT / .GPX / .TCX
              </Button>
              <ActivityImportSheet
                open={importOpen}
                onOpenChange={setImportOpen}
              />
            </section>
          ) : null}

          {/* Recorded manual reflections (hidden when auto-synced without manual notes/RPE/feeling) */}
          {(() => {
            const visibleLogs = matchedActivity
              ? optimisticLogs.filter(
                  (log) =>
                    Boolean(log.notes?.trim()) ||
                    log.rpe !== null ||
                    log.feeling !== null,
                )
              : optimisticLogs;
            if (visibleLogs.length === 0) return null;
            return (
              <section className="space-y-2.5 border-t border-border pt-6">
                <h3 className="text-base font-bold tracking-tight text-foreground">
                  Catatan Tersimpan
                </h3>
                <ul className="space-y-2">
                  {visibleLogs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-xl border border-l-2 border-border border-l-accent bg-surface-2 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-semibold text-foreground tabular-nums">
                        <span>
                          {log.actualDistanceM !== null
                            ? formatMetersAsKmId(log.actualDistanceM)
                            : "0 km"}{" "}
                          ·{" "}
                          {log.actualDurationS !== null
                            ? formatDurationMinutesId(log.actualDurationS)
                            : "0 menit"}
                        </span>
                        <span>
                          {log.rpe ? `RPE ${log.rpe}/10` : ""}
                          {log.feeling
                            ? ` · ${
                                FEELING_OPTIONS.find(
                                  (f) => f.value === log.feeling,
                                )?.label ?? log.feeling
                              }`
                            : ""}
                        </span>
                      </div>
                      {log.notes ? (
                        <p className="mt-1.5 text-muted">{log.notes}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })()}

          {/* Tropical Heat & Humidity Pace Calculator */}
          {isRunSession &&
          session.targetPaceLowS !== null &&
          session.targetPaceHighS !== null ? (
            <TropicalPaceCalculator
              fastSecPerKm={session.targetPaceLowS}
              slowSecPerKm={session.targetPaceHighS}
              targetRpe={session.targetRpe}
              initialWeather={currentWeather}
            />
          ) : null}

          {matchedActivity ? coachCards : null}
        </div>
      </div>

      {/* Full-Width Lap, Heart Rate & Cadence Breakdown Table */}
      {matchedActivity?.telemetry &&
      ((matchedActivity.telemetry.laps?.length ?? 0) > 0 ||
        (matchedActivity.telemetry.kmSplits?.length ?? 0) > 0)
        ? (() => {
            const tel = matchedActivity.telemetry!;
            const hasLaps = (tel.laps?.length ?? 0) > 0;
            const hasKm = (tel.kmSplits?.length ?? 0) > 0;
            const activeLapMode =
              lapTab === "laps" && hasLaps ? "laps" : hasKm ? "km" : "laps";

            const workLaps = (tel.laps ?? []).filter(
              (l) =>
                l.paceSecPerKm > 0 &&
                l.type !== "recovery" &&
                l.distanceM >= 200,
            );
            const lapPool =
              workLaps.length > 0
                ? workLaps
                : (tel.laps ?? []).filter((l) => l.paceSecPerKm > 0);
            const fastestLapNum =
              lapPool.length > 0
                ? lapPool.reduce((best, l) =>
                    l.paceSecPerKm < best.paceSecPerKm ? l : best,
                  ).lapNumber
                : null;
            const hrLaps = (tel.laps ?? []).filter((l) => (l.avgHr ?? 0) > 0);
            const peakHrLapNum =
              hrLaps.length > 0
                ? hrLaps.reduce((best, l) =>
                    (l.avgHr ?? 0) > (best.avgHr ?? 0) ? l : best,
                  ).lapNumber
                : null;

            const kmPool = (tel.kmSplits ?? []).filter(
              (s) => s.paceSecPerKm > 0 && s.distanceM >= 500,
            );
            const fastestKmLabel =
              kmPool.length > 0
                ? kmPool.reduce((best, s) =>
                    s.paceSecPerKm < best.paceSecPerKm ? s : best,
                  ).kmLabel
                : null;
            const hrKmPool = (tel.kmSplits ?? []).filter(
              (s) => (s.avgHr ?? 0) > 0,
            );
            const peakHrKmLabel =
              hrKmPool.length > 0
                ? hrKmPool.reduce((best, s) =>
                    (s.avgHr ?? 0) > (best.avgHr ?? 0) ? s : best,
                  ).kmLabel
                : null;

            return (
              <TelemetrySection
                topBorder
                className="space-y-3 pt-6"
                title="Lap Breakdown, Heart Rate & Cadence"
                action={
                  hasLaps && hasKm ? (
                    <SegmentedTabs
                      ariaLabel="Mode rincian split lari"
                      layoutGroupId={`lap-mode-${session.id}`}
                      value={activeLapMode}
                      onChange={(val) => setLapTab(val as "laps" | "km")}
                      options={[
                        { value: "laps", label: "Per Lap Jam" },
                        { value: "km", label: "Per Km" },
                      ]}
                    />
                  ) : undefined
                }
              >
                <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-border bg-surface-2 text-muted">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">
                          {activeLapMode === "laps" ? "Lap" : "Split"}
                        </th>
                        <th className="px-3.5 py-2.5 font-semibold">Jarak</th>
                        <th className="px-3.5 py-2.5 font-semibold">Waktu</th>
                        <th className="px-3.5 py-2.5 font-semibold">Pace</th>
                        <th className="px-3.5 py-2.5 font-semibold">
                          Heart Rate
                        </th>
                        <th className="px-3.5 py-2.5 font-semibold">Cadence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {activeLapMode === "laps"
                        ? (tel.laps ?? []).map((lap) => {
                            const mins = Math.floor(lap.durationS / 60);
                            const secs = lap.durationS % 60;
                            const isFastest = fastestLapNum === lap.lapNumber;
                            const isPeakHr = peakHrLapNum === lap.lapNumber;
                            const isRecovery = lap.type === "recovery";
                            return (
                              <tr
                                key={lap.lapNumber}
                                className={
                                  isRecovery ? "bg-surface-2/50" : undefined
                                }
                              >
                                <td className="px-3.5 py-2.5 font-semibold whitespace-nowrap text-foreground">
                                  Lap {lap.lapNumber}
                                  {isRecovery ? (
                                    <span className="ml-1.5 rounded bg-zone-easy/15 px-1.5 py-0.5 text-[10px] font-semibold text-zone-easy-strong dark:text-zone-easy">
                                      Pulih
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {lap.distanceM >= 1000
                                    ? `${(lap.distanceM / 1000)
                                        .toFixed(2)
                                        .replace(".", ",")} km`
                                    : `${lap.distanceM} m`}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {mins}:{String(secs).padStart(2, "0")}
                                </td>
                                <td
                                  className={
                                    isFastest
                                      ? "bg-accent/10 px-3.5 py-2.5 font-bold whitespace-nowrap text-accent"
                                      : "px-3.5 py-2.5 font-semibold whitespace-nowrap text-foreground"
                                  }
                                >
                                  {formatPaceSecPerKmId(lap.paceSecPerKm)}
                                </td>
                                <td
                                  className={
                                    isPeakHr
                                      ? "px-3.5 py-2.5 font-bold whitespace-nowrap text-zone-tempo-strong dark:text-zone-tempo"
                                      : "px-3.5 py-2.5 whitespace-nowrap text-muted"
                                  }
                                >
                                  {lap.avgHr
                                    ? `${lap.avgHr}${lap.maxHr ? ` / ${lap.maxHr}` : ""}`
                                    : "—"}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {lap.avgCadenceSpm
                                    ? `${lap.avgCadenceSpm} spm`
                                    : "—"}
                                </td>
                              </tr>
                            );
                          })
                        : (tel.kmSplits ?? []).map((sp) => {
                            const mins = Math.floor(sp.durationS / 60);
                            const secs = sp.durationS % 60;
                            const isFastest = fastestKmLabel === sp.kmLabel;
                            const isPeakHr = peakHrKmLabel === sp.kmLabel;
                            return (
                              <tr key={sp.kmLabel}>
                                <td className="px-3.5 py-2.5 font-semibold whitespace-nowrap text-foreground">
                                  {sp.kmLabel}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {(sp.distanceM / 1000)
                                    .toFixed(2)
                                    .replace(".", ",")}{" "}
                                  km
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {mins}:{String(secs).padStart(2, "0")}
                                </td>
                                <td
                                  className={
                                    isFastest
                                      ? "bg-accent/10 px-3.5 py-2.5 font-bold whitespace-nowrap text-accent"
                                      : "px-3.5 py-2.5 font-semibold whitespace-nowrap text-foreground"
                                  }
                                >
                                  {formatPaceSecPerKmId(sp.paceSecPerKm)}
                                </td>
                                <td
                                  className={
                                    isPeakHr
                                      ? "px-3.5 py-2.5 font-bold whitespace-nowrap text-zone-tempo-strong dark:text-zone-tempo"
                                      : "px-3.5 py-2.5 whitespace-nowrap text-muted"
                                  }
                                >
                                  {sp.avgHr
                                    ? `${sp.avgHr}${sp.maxHr ? ` / ${sp.maxHr}` : ""}`
                                    : "—"}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap text-muted">
                                  {sp.avgCadenceSpm
                                    ? `${sp.avgCadenceSpm} spm`
                                    : "—"}
                                </td>
                              </tr>
                            );
                          })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                    Pace tercepat
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full bg-zone-tempo-strong dark:bg-zone-tempo"
                      aria-hidden="true"
                    />
                    Peak Heart Rate
                  </span>
                  {activeLapMode === "laps" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full bg-zone-easy-strong dark:bg-zone-easy"
                        aria-hidden="true"
                      />
                      Segmen pemulihan
                    </span>
                  ) : null}
                </div>
              </TelemetrySection>
            );
          })()
        : null}

      {/* Full-Width Runner Strength & Mobility Exercise Library */}
      <SessionExercisesSection bundle={bundle.exercisesBundle} columns={4} />

      {/* Sheet 1: Manual Log */}
      <Sheet
        open={logOpen}
        onOpenChange={setLogOpen}
        title={copy.logSheetTitle}
      >
        <form onSubmit={handleManualLogSubmit} className="space-y-4">
          <h3 className="font-display text-lg font-bold text-foreground">
            {copy.logSheetTitle}
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="log-distance-km"
                className="mb-1 block font-sans text-xs font-semibold text-muted"
              >
                Jarak (km)
              </label>
              <input
                id="log-distance-km"
                type="number"
                step="0.1"
                min={0}
                max={120}
                value={actualDistanceKm}
                onChange={(e) => setActualDistanceKm(Number(e.target.value))}
                className="min-h-[44px] w-full [appearance:textfield] rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-base font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>

            <div>
              <label
                htmlFor="log-duration-min"
                className="mb-1 block font-sans text-xs font-semibold text-muted"
              >
                Durasi (menit)
              </label>
              <input
                id="log-duration-min"
                type="number"
                min={1}
                max={720}
                value={actualDurationMin}
                onChange={(e) => setActualDurationMin(Number(e.target.value))}
                className="min-h-[44px] w-full [appearance:textfield] rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-base font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block font-sans text-xs font-semibold text-muted">
              RPE (1 = Sangat Ringan, 10 = Maksimal)
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={rpe === val}
                  onClick={() => setRpe(val)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                    rpe === val
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block font-sans text-xs font-semibold text-muted">
              Perasaan tubuh setelah sesi
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEELING_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={feeling === opt.value}
                  onClick={() => setFeeling(opt.value)}
                  className={`min-h-[48px] cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                    opt.value === "pain" ? "sm:col-span-2" : ""
                  } ${
                    feeling === opt.value
                      ? "border-accent bg-surface-2 shadow-sm"
                      : "border-border bg-surface hover:bg-surface-2"
                  }`}
                >
                  <span className="block text-xs font-bold text-foreground">
                    {opt.label}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {opt.hint}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {feeling === "pain" ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-border-strong/30 bg-surface-2 p-3 text-xs"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning text-ink">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="leading-relaxed text-foreground">
                {copy.painWarning}
              </p>
            </div>
          ) : null}

          <Textarea
            id="log-notes"
            label="Catatan singkat (opsional)"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: cuaca lembap, kaki terasa ringan di 3 km akhir"
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isBusy}
            className="w-full"
          >
            {isBusy ? "Menyimpan..." : copy.logConfirm}
          </Button>
        </form>
      </Sheet>

      {/* Sheet 2: Move / Reschedule */}
      <Sheet
        open={moveOpen}
        onOpenChange={setMoveOpen}
        title={copy.moveSheetTitle}
      >
        <form onSubmit={handleMoveSubmit} className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {copy.moveSheetTitle}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {copy.moveSheetDesc}
            </p>
          </div>

          <DatePicker
            id="move-target-date"
            label="Tanggal tujuan"
            minDate={plan.startDate}
            maxDate={plan.endDate}
            value={targetDate}
            onChange={(dateIso) => setTargetDate(dateIso)}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isBusy}
            className="w-full"
          >
            {isBusy ? "Memeriksa aturan..." : copy.moveConfirm}
          </Button>
        </form>
      </Sheet>

      {/* Sheet 3: Swap */}
      <Sheet
        open={swapOpen}
        onOpenChange={setSwapOpen}
        title={copy.swapSheetTitle}
      >
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {copy.swapSheetTitle}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {copy.swapSheetDesc}
            </p>
          </div>

          {swapCandidates.length === 0 && restDayDates.length === 0 ? (
            <p className="text-sm text-muted">{copy.swapEmpty}</p>
          ) : (
            (() => {
              const sessionDow = getDayOfWeekIso(session.date);
              const mondayOffset = sessionDow === 0 ? -6 : 1 - sessionDow;
              const startMondayIso = addDaysIso(session.date, mondayOffset);
              const calendarDates = Array.from({ length: 14 }, (_, idx) =>
                addDaysIso(startMondayIso, idx),
              );
              const restSet = new Set(restDayDates);
              const candsByDate = new Map<string, typeof swapCandidates>();
              for (const cand of swapCandidates) {
                const list = candsByDate.get(cand.date) ?? [];
                list.push(cand);
                candsByDate.set(cand.date, list);
              }

              const selectedDate = swapTargetId.startsWith("rest:")
                ? swapTargetId.slice(5)
                : (swapCandidates.find((c) => c.id === swapTargetId)?.date ??
                  restDayDates[0] ??
                  swapCandidates[0]?.date ??
                  "");
              const selectedDayCands = selectedDate
                ? (candsByDate.get(selectedDate) ?? [])
                : [];
              const selectedIsRest = selectedDate
                ? restSet.has(selectedDate)
                : false;

              const week1Dates = calendarDates.slice(0, 7);
              const week2Dates = calendarDates.slice(7, 14);
              const weekRows = [
                {
                  label: `Minggu Ini · ${formatIsoDateShortId(week1Dates[0]!)}–${formatIsoDateShortId(week1Dates[6]!)}`,
                  dates: week1Dates,
                },
                {
                  label: `Minggu Depan · ${formatIsoDateShortId(week2Dates[0]!)}–${formatIsoDateShortId(week2Dates[6]!)}`,
                  dates: week2Dates,
                },
              ];

              return (
                <div className="space-y-3.5">
                  <div className="space-y-3 rounded-2xl border border-border bg-surface-2 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium text-muted">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-accent" />
                        Sesi ini
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-zone-easy-strong dark:bg-zone-easy" />
                        Easy
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-zone-tempo-strong dark:bg-zone-tempo" />
                        Tempo/Long
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-secondary" />
                        Rest Day
                      </span>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold tracking-wide text-muted">
                      <span>Sn</span>
                      <span>Sl</span>
                      <span>Rb</span>
                      <span>Km</span>
                      <span>Jm</span>
                      <span>Sb</span>
                      <span>Mg</span>
                    </div>

                    {weekRows.map((wk) => (
                      <div key={wk.label} className="space-y-1.5">
                        <p className="text-[10px] font-semibold text-muted">
                          {wk.label}
                        </p>
                        <div className="grid grid-cols-7 gap-1.5">
                          {wk.dates.map((dateIso) => {
                            const dayNum = Number(dateIso.slice(8, 10));
                            const isPast = dateIso < bundle.todayIso;
                            const isCurrent = dateIso === session.date;
                            const isRest = restSet.has(dateIso);
                            const dayCands = candsByDate.get(dateIso) ?? [];
                            const isSelectable =
                              !isPast && (isRest || dayCands.length > 0);
                            const isSelected = selectedDate === dateIso;

                            const firstRun = dayCands.find((c) =>
                              isRunningSessionType(c.type),
                            );
                            const isHardRun =
                              firstRun &&
                              (firstRun.type === "tempo" ||
                                firstRun.type === "interval" ||
                                firstRun.type === "hill_strides" ||
                                firstRun.type === "long_run");

                            const badgeText = isCurrent
                              ? "Sesi"
                              : isRest
                                ? "Rest"
                                : firstRun
                                  ? firstRun.plannedDistanceM
                                    ? `${Math.round(firstRun.plannedDistanceM / 1000)}k`
                                    : "Lari"
                                  : dayCands.length > 0
                                    ? "Lat"
                                    : "—";

                            const cellToneClass = !isSelectable
                              ? "cursor-not-allowed border-transparent bg-surface/40 opacity-35"
                              : isSelected
                                ? "cursor-pointer border-accent bg-accent/15 ring-2 ring-accent shadow-sm"
                                : isCurrent
                                  ? "cursor-pointer border-accent/45 bg-accent/10 hover:border-accent"
                                  : isRest
                                    ? "cursor-pointer border-dashed border-secondary/45 bg-secondary/10 hover:border-secondary"
                                    : isHardRun
                                      ? "cursor-pointer border-zone-tempo-strong/35 bg-zone-tempo/10 hover:border-zone-tempo-strong dark:border-zone-tempo/40"
                                      : firstRun
                                        ? "cursor-pointer border-zone-easy-strong/35 bg-zone-easy/10 hover:border-zone-easy-strong dark:border-zone-easy/40"
                                        : "cursor-pointer border-accent/30 bg-accent/5 hover:border-accent";

                            const badgeToneClass = isSelected
                              ? "text-accent"
                              : isCurrent
                                ? "text-accent"
                                : isRest
                                  ? "text-secondary"
                                  : isHardRun
                                    ? "text-zone-tempo-strong dark:text-zone-tempo"
                                    : firstRun
                                      ? "text-zone-easy-strong dark:text-zone-easy"
                                      : "text-muted";

                            return (
                              <button
                                key={dateIso}
                                type="button"
                                disabled={!isSelectable}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  if (isRest) {
                                    setSwapTargetId(`rest:${dateIso}`);
                                  } else if (dayCands[0]) {
                                    setSwapTargetId(dayCands[0].id);
                                  }
                                }}
                                className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-center transition-all focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${cellToneClass}`}
                              >
                                <span className="font-mono text-xs font-extrabold text-foreground tabular-nums">
                                  {dayNum}
                                </span>
                                <span
                                  className={`text-[10px] font-bold ${badgeToneClass}`}
                                >
                                  {badgeText}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {selectedDate ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted">
                        Pilihan pada{" "}
                        {getFullDayLabelId(getDayOfWeekIso(selectedDate))},{" "}
                        {formatIsoDateShortId(selectedDate)}:
                      </p>
                      {selectedIsRest ? (
                        <button
                          type="button"
                          aria-pressed={swapTargetId === `rest:${selectedDate}`}
                          onClick={() =>
                            setSwapTargetId(`rest:${selectedDate}`)
                          }
                          className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                            swapTargetId === `rest:${selectedDate}`
                              ? "border-accent bg-surface-2 shadow-sm"
                              : "border-border bg-surface hover:bg-surface-2"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground">
                              Hari Istirahat &amp; Pemulihan
                            </p>
                            <p className="text-xs text-muted">
                              Pindahkan Easy Run ke hari ini
                            </p>
                          </div>
                          <StickerChip variant="rest" size="sm">
                            Rest Day
                          </StickerChip>
                        </button>
                      ) : null}
                      {selectedDayCands.map((cand) => {
                        const selected = cand.id === swapTargetId;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSwapTargetId(cand.id)}
                            className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                              selected
                                ? "border-accent bg-surface-2 shadow-sm"
                                : "border-border bg-surface hover:bg-surface-2"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-foreground">
                                {cand.title}
                              </p>
                            </div>
                            <StickerChip
                              variant={SESSION_TYPE_ZONE_VARIANT[cand.type]}
                            >
                              {cand.plannedDistanceM &&
                              cand.plannedDistanceM > 0
                                ? `${formatKmId(cand.plannedDistanceM / 1000)} km`
                                : SESSION_TYPE_LABELS[cand.type]}
                            </StickerChip>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={isBusy || !swapTargetId}
                    onClick={handleSwapSubmit}
                    className="mt-2 w-full"
                  >
                    {isBusy ? "Memvalidasi..." : "Tukar sekarang"}
                  </Button>
                </div>
              );
            })()
          )}
        </div>
      </Sheet>

      {/* Sheet 4: Skip confirmation */}
      <Sheet
        open={skipOpen}
        onOpenChange={setSkipOpen}
        title={copy.skipSheetTitle}
      >
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {copy.skipSheetTitle}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {copy.skipSheetDesc}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSkipOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isBusy}
              onClick={handleSkipConfirm}
            >
              {isBusy ? "Menyimpan..." : copy.skipConfirm}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
