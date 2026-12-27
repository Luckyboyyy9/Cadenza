"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CloudSun,
  Coffee,
  HeartHandshake,
  HeartPulse,
  MessageSquareText,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Watch,
} from "lucide-react";
import {
  formatDurationMinutesId,
  formatKmId,
  formatMetersAsKmId,
  formatPaceWindowId,
  PHASE_LABELS,
  SESSION_TYPE_LABELS,
  SESSION_TYPE_ZONE_VARIANT,
  TRAINING_UI_COPY,
} from "@/lib/i18n/training-ui";
import type { TodayDashboardData } from "@/lib/training/dashboard";
import { diffDaysIso } from "@/lib/training/date";
import type { SessionAutoReview } from "@/lib/training/progress";
import type { ZoneRecheckAdvice } from "@/lib/training/zones";
import type { OptimalRunningWindow } from "@/services/weather.service";
import type {
  HeartRateRange,
  HrZonesSource,
  MorningWellnessSnapshot,
} from "@/types/training";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";
import { ActivityImportSheet } from "@/components/integrations/activity-import-sheet";
import { IntensityBar } from "./intensity-bar";
import { ProgressRing } from "./progress-ring";
import { WeekStrip } from "./week-strip";

interface TodayBentoProps {
  dashboard: TodayDashboardData;
  todayHrTarget?: HeartRateRange | null;
  hrZonesSource?: HrZonesSource;
  morningWellness?: MorningWellnessSnapshot | null;
  raceDate?: string | null;
  todayIso?: string;
  optimalRunWindow?: OptimalRunningWindow | null;
  zoneRecheck?: ZoneRecheckAdvice;
  showOnboardingSuccess?: boolean;
  upcomingRaceHref?: string | null;
  upcomingRaceTitle?: string | null;
  intervalsConnected?: boolean;
  todayAutoReview?: SessionAutoReview | null;
  todayVerifiedByWatch?: {
    providerLabel: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
  } | null;
}

/**
 * Editorial /today dashboard view using the Fajar Telemetri palette:
 * one focal Hero Sesi card on the left paired with a calm hairline-divided
 * coaching, weather, wellness, and consistency column on the right,
 * plus the 7-day strip and weekly volume ring below.
 */
export function TodayBento({
  dashboard,
  todayHrTarget = null,
  hrZonesSource,
  morningWellness = null,
  raceDate = null,
  todayIso,
  optimalRunWindow = null,
  zoneRecheck,
  showOnboardingSuccess = false,
  upcomingRaceHref = null,
  upcomingRaceTitle = null,
  intervalsConnected = false,
  todayAutoReview = null,
  todayVerifiedByWatch = null,
}: TodayBentoProps) {
  const router = useRouter();
  const copy = TRAINING_UI_COPY.today;
  const shownToastRef = React.useRef(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [recoveryOpen, setRecoveryOpen] = React.useState(false);
  const [recoveryDays, setRecoveryDays] = React.useState<3 | 5 | 7>(3);
  const [recoveryReason, setRecoveryReason] = React.useState<
    "sick" | "injured"
  >("sick");
  const [pausingRecovery, setPausingRecovery] = React.useState(false);

  const daysSinceRace =
    raceDate && todayIso ? diffDaysIso(raceDate, todayIso) : null;
  const isPostRaceWindow =
    daysSinceRace !== null && daysSinceRace >= 1 && daysSinceRace <= 14;

  const handleRecoveryConfirm = async () => {
    if (pausingRecovery) return;
    setPausingRecovery(true);
    try {
      const res = await fetch("/api/sessions/recovery-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          days: recoveryDays,
          reason: recoveryReason,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menjeda jadwal.");
        return;
      }
      setRecoveryOpen(false);
      toast.success(
        data.message ?? "Jadwal dijeda aman. Fokus istirahat dulu ya.",
      );
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat mengaktifkan mode pemulihan.");
    } finally {
      setPausingRecovery(false);
    }
  };

  React.useEffect(() => {
    if (showOnboardingSuccess && !shownToastRef.current) {
      shownToastRef.current = true;
      toast.success(copy.onboardingSuccessToast);
    }
  }, [showOnboardingSuccess, copy.onboardingSuccessToast]);

  const session = dashboard.todaySession;
  const isRestDay = !session || session.type === "rest";
  const isCompleted = session?.status === "completed";

  return (
    <div className="space-y-8">
      <Toaster />

      {/* Conditional priority notices (Post-race recovery FR-20c / Race-day planner FR-51) */}
      {isPostRaceWindow ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-zone-easy-strong/40 bg-zone-easy/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <HeartHandshake
              className="mt-0.5 h-5 w-5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-foreground">
                Pemulihan Pasca-Lomba (Hari ke-{daysSinceRace} dari 14)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Otot dan sendi masih memulihkan diri setelah lomba. Pertahankan
                lari ringan atau istirahat selama 7–14 hari sebelum menyusun
                target lomba berikutnya.
              </p>
            </div>
          </div>
          <Link href="/onboarding" className="shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
            >
              Atur Siklus Baru
            </Button>
          </Link>
        </div>
      ) : upcomingRaceHref ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">
              Perencana Hari Lomba &amp; Panduan Hidrasi Siap
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Cek strategi segmen, rentang cairan/energi, serta daftar persiapan
              7 hari terakhir untuk {upcomingRaceTitle ?? "lomba mendatang"}.
            </p>
          </div>
          <Link href={upcomingRaceHref} className="shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
            >
              Buka Perencana Lomba
            </Button>
          </Link>
        </div>
      ) : null}

      {/* Top Row: Focal Session Hero (7 cols) + Calm Hairline Side Column (5 cols) */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        <HeroSpotlight
          aria-label="Sesi hari ini"
          variant={isRestDay ? "plain" : "accent"}
          padding="spacious"
          className="flex flex-col justify-between gap-6 lg:col-span-7"
        >
          {isRestDay ? (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StickerChip variant="rest" className="gap-1.5">
                    <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.restDayBadge}
                  </StickerChip>
                  {dashboard.currentWeek ? (
                    <span className="text-xs font-semibold text-accent">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                <div>
                  <h2 className="max-w-[16ch] font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-foreground sm:text-4xl">
                    {copy.restDayTitle}
                  </h2>
                  <p className="mt-2.5 max-w-[48ch] text-sm leading-relaxed text-muted">
                    {copy.restDayBody}
                  </p>
                </div>

                <ul className="divide-y divide-border border-t border-border pt-2 text-xs text-foreground">
                  {copy.restDayTips.map((tip) => (
                    <li key={tip} className="flex items-start gap-2.5 py-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed">{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {session ? (
                <Link
                  href={`/plan/${session.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-accent underline underline-offset-4 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                >
                  Lihat catatan pemulihan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StickerChip
                    variant={SESSION_TYPE_ZONE_VARIANT[session.type]}
                  >
                    {SESSION_TYPE_LABELS[session.type]}
                  </StickerChip>

                  {isCompleted ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {todayVerifiedByWatch ? (
                        <StickerChip variant="easy" size="sm" className="gap-1">
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Terverifikasi Jam
                        </StickerChip>
                      ) : session.type !== "strength" &&
                        session.type !== "mobility" ? (
                        <StickerChip variant="steady" size="sm">
                          Klaim Manual · Belum Data Jam
                        </StickerChip>
                      ) : (
                        <StickerChip variant="easy" size="sm" className="gap-1">
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Selesai
                        </StickerChip>
                      )}
                    </div>
                  ) : dashboard.currentWeek ? (
                    <span className="text-xs font-semibold text-accent">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                {/* Big Hero Metric: Target Distance first, then title & duration */}
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-display text-5xl leading-[0.95] font-extrabold tracking-tighter text-foreground tabular-nums sm:text-6xl">
                      {session.plannedDistanceM && session.plannedDistanceM > 0
                        ? formatMetersAsKmId(session.plannedDistanceM)
                        : formatDurationMinutesId(session.plannedDurationS)}
                    </span>
                    {session.plannedDistanceM &&
                    session.plannedDistanceM > 0 &&
                    session.plannedDurationS ? (
                      <span className="text-sm font-medium text-muted tabular-nums">
                        sekitar{" "}
                        {formatDurationMinutesId(session.plannedDurationS)}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2.5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    {session.title}
                  </h2>
                </div>

                {/* Target Summary Strip */}
                <dl className="grid grid-cols-1 gap-4 border-y border-border py-4 tabular-nums sm:grid-cols-3">
                  {todayHrTarget ? (
                    <div>
                      <dd className="text-lg font-extrabold text-foreground">
                        {todayHrTarget.minBpm}–{todayHrTarget.maxBpm}
                      </dd>
                      <dt className="text-xs text-muted">
                        Zona {todayHrTarget.zoneNumber} · bpm
                        {hrZonesSource === "smartwatch_intervals"
                          ? " (Jam Tangan)"
                          : ""}
                      </dt>
                    </div>
                  ) : null}

                  {session.targetPaceLowS !== null ? (
                    <div>
                      <dd className="text-lg font-extrabold text-foreground">
                        {formatPaceWindowId(
                          session.targetPaceLowS,
                          session.targetPaceHighS,
                        )}
                      </dd>
                      <dt className="text-xs text-muted">Target Pace</dt>
                    </div>
                  ) : null}

                  {session.targetRpe ? (
                    <div>
                      <dd className="text-lg font-extrabold text-foreground">
                        {session.targetRpe}/10
                      </dd>
                      <dt className="text-xs text-muted">RPE dari 10</dt>
                    </div>
                  ) : null}
                </dl>

                <IntensityBar
                  sessionType={session.type}
                  structure={session.structure}
                  showLabels
                />

                {todayAutoReview && todayVerifiedByWatch ? (
                  <div className="space-y-2.5 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Watch
                          className="h-3.5 w-3.5 text-accent"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-bold text-foreground">
                          Analisis Lari Hari Ini (
                          {todayVerifiedByWatch.providerLabel})
                        </h3>
                      </div>
                      <StickerChip
                        variant={
                          todayAutoReview.verdict === "on_target"
                            ? "easy"
                            : todayAutoReview.verdict === "easy_drift" ||
                                todayAutoReview.verdict === "incomplete"
                              ? "steady"
                              : "hard"
                        }
                        size="sm"
                      >
                        {todayAutoReview.verdictBadge}
                      </StickerChip>
                    </div>
                    <p className="font-mono text-xs text-muted tabular-nums">
                      {todayAutoReview.plannedVsActualText}
                    </p>
                    <CalloutNote
                      tone="accent"
                      title={todayAutoReview.mainQuestion}
                    >
                      <div className="mt-1 space-y-1">
                        {todayAutoReview.driftNote ? (
                          <p>{todayAutoReview.driftNote}</p>
                        ) : null}
                        {todayAutoReview.weatherNote ? (
                          <p className="font-medium text-zone-steady-strong dark:text-zone-steady">
                            {todayAutoReview.weatherNote}
                          </p>
                        ) : null}
                        <p className="text-foreground">
                          {todayAutoReview.recommendation}
                        </p>
                      </div>
                    </CalloutNote>
                  </div>
                ) : !isCompleted &&
                  intervalsConnected &&
                  session.type !== "strength" &&
                  session.type !== "mobility" ? (
                  <CalloutNote tone="neutral">
                    Garmin Connect (Intervals.icu) terhubung: selesai lari,
                    Cadenza otomatis menarik data dan menampilkan analisis
                    harian sesi ini tanpa klik manual.
                  </CalloutNote>
                ) : null}
              </div>

              <div className="pt-1">
                <Link
                  href={`/plan/${session.id}`}
                  className="block sm:inline-block"
                >
                  <Button
                    type="button"
                    variant={isCompleted ? "secondary" : "primary"}
                    size="lg"
                    className="min-h-[44px] w-full gap-2 sm:w-auto"
                  >
                    <span>
                      {isCompleted ? copy.heroCompletedCta : copy.heroCta}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </>
          )}
        </HeroSpotlight>

        {/* Right Side List: Coach Notes, Optimal Window, Morning Wellness, Zone Recheck, Weekly Consistency */}
        <aside className="divide-y divide-border lg:col-span-5">
          {/* 1. Catatan Coach */}
          <section className="space-y-2 pb-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareText
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-foreground">
                  {copy.coachTitle}
                </h3>
              </div>
              <Link
                href="/coach"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <span>Tanya Coach AI</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-sm leading-relaxed text-muted">
              {dashboard.coachMessages.join(" ")}
            </p>
          </section>

          {/* 2. Jam Lari Terbaik Hari Ini (FR-38) */}
          {optimalRunWindow ? (
            <section className="space-y-1.5 py-5">
              <div className="flex items-center gap-2">
                <CloudSun
                  className="h-4 w-4 shrink-0 text-zone-steady-strong dark:text-zone-steady"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-foreground">
                  Jam lari terbaik ({optimalRunWindow.cityLabel})
                </h3>
              </div>
              <p className="text-base font-extrabold text-foreground tabular-nums">
                {optimalRunWindow.windowLabel}
              </p>
              <p className="text-xs leading-relaxed text-muted">
                Perkiraan {optimalRunWindow.tempC}°C · kelembapan{" "}
                {optimalRunWindow.humidityPct}% · peluang hujan{" "}
                {optimalRunWindow.precipProb}%. {optimalRunWindow.tip}
              </p>
            </section>
          ) : null}

          {/* 3. Pemulihan Pagi (Intervals.icu wellness) */}
          {morningWellness ? (
            <section className="space-y-2.5 py-5">
              <div className="flex items-center gap-2">
                <HeartPulse
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-foreground">
                  Pemulihan pagi ({morningWellness.wellnessDate})
                </h3>
              </div>
              <dl className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                {morningWellness.sleepSecs !== null &&
                morningWellness.sleepSecs > 0 ? (
                  <div>
                    <dd className="text-base font-bold text-foreground">
                      {(morningWellness.sleepSecs / 3600).toFixed(1)} jam
                    </dd>
                    <dt className="mt-0.5 inline-flex items-center gap-1 text-muted">
                      <Moon className="h-3 w-3" aria-hidden="true" />
                      Durasi tidur
                    </dt>
                  </div>
                ) : null}
                {morningWellness.restingHrLatest !== null ? (
                  <div>
                    <dd className="text-base font-bold text-foreground">
                      {morningWellness.restingHrLatest}
                    </dd>
                    <dt className="mt-0.5 text-muted">
                      Detak istirahat
                      {morningWellness.restingHrBaseline !== null ? (
                        <span className="block text-[11px]">
                          rata {morningWellness.restingHrBaseline}
                        </span>
                      ) : null}
                    </dt>
                  </div>
                ) : null}
                {morningWellness.hrvRmssd !== null ? (
                  <div>
                    <dd className="text-base font-bold text-foreground">
                      {Math.round(morningWellness.hrvRmssd)} ms
                    </dd>
                    <dt className="mt-0.5 text-muted">Variabilitas jantung</dt>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          {/* 4. Cek Ulang Zona (FR-39) */}
          {zoneRecheck?.shouldRecheck ? (
            <section className="space-y-2 py-5">
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-foreground">
                  Cek ulang zona
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {zoneRecheck.message}
              </p>
              <Link
                href="/progress"
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <span>Catat Hasil Tes / Lomba</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </section>
          ) : null}

          {/* 5. Konsistensi Mingguan & Streak Aman */}
          <section className="space-y-2.5 pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">
                {copy.consistencyTitle}
              </h3>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {dashboard.streakWeeks} {copy.streakUnit}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <p className="text-base font-bold text-foreground">
                {dashboard.consistency.statusLabel}
              </p>
              <span className="text-xs text-muted tabular-nums">
                {dashboard.consistency.completedSessions} dari{" "}
                {dashboard.consistency.elapsedSessions} sesi (
                {dashboard.consistency.consistencyPct}%)
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={`Progres ${copy.consistencyTitle}`}
              aria-valuenow={dashboard.consistency.consistencyPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
            >
              <div
                style={{ width: `${dashboard.consistency.consistencyPct}%` }}
                className="h-full rounded-full bg-accent transition-all"
              />
            </div>

            <Link
              href="/progress"
              className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span>Lihat analitik &amp; tren detak jantung</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>

      {/* Bottom Editorial Strip: Full-Width 7-Day Schedule + Inline Weekly Volume Ring */}
      <section className="space-y-4 border-t border-border pt-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {copy.weekStripTitle}
              </h2>
              {dashboard.currentWeek ? (
                <p className="mt-0.5 text-xs text-muted">
                  Minggu {dashboard.currentWeek.weekIndex} ·{" "}
                  {PHASE_LABELS[dashboard.currentWeek.phase]}
                </p>
              ) : null}
            </div>

            {dashboard.raceDaysRemaining !== null &&
            dashboard.raceDaysRemaining >= 0 ? (
              <StickerChip variant="volt">
                {TRAINING_UI_COPY.plan.raceCountdown(
                  dashboard.raceDaysRemaining,
                )}
              </StickerChip>
            ) : !raceDate ? (
              <Link
                href="/plan"
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <span>Punya event lomba? Atur di Jadwal</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          <div className="flex items-center gap-3.5">
            <ProgressRing
              valuePct={dashboard.weekProgressPct}
              size={68}
              strokeWidth={7}
              label="Progres jarak minggu ini"
              centerTop={`${dashboard.weekProgressPct}%`}
            />
            <div>
              <p className="text-xs font-medium text-muted">
                {copy.weekVolumeTitle}
              </p>
              <p className="text-base font-extrabold text-foreground tabular-nums">
                {formatKmId(dashboard.weekCompletedKm)}{" "}
                <span className="text-xs font-medium text-muted">
                  / {formatKmId(dashboard.weekTargetKm)} km
                </span>
              </p>
            </div>
          </div>
        </div>

        <WeekStrip days={dashboard.weekStrip} />
      </section>

      {/* Utility Action Strip: Watch Import + Sync + Sick/Injury Mode */}
      <div className="flex flex-col gap-4 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5 sm:flex-1">
          <Watch
            className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
            aria-hidden="true"
          />
          <p className="leading-relaxed">{copy.syncHint}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRecoveryOpen(true)}
            className="min-h-[44px] gap-1.5 border border-warning-strong/35 text-warning-strong dark:text-warning"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saya Sakit / Cedera</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setImportOpen(true)}
            className="min-h-[44px]"
          >
            Impor Jam
          </Button>
          <Link
            href="/profile"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-3.5 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            Smartwatch / Sync
          </Link>
        </div>
      </div>

      <ActivityImportSheet open={importOpen} onOpenChange={setImportOpen} />

      <Sheet
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        title="Mode Pemulihan Sakit / Cedera"
      >
        <div className="space-y-4 font-sans text-sm">
          <p className="text-xs leading-relaxed text-muted">
            Istirahat adalah bagian penting dari progres yang aman. Sesi lari
            terjadwal selama rentang jeda akan ditandai istirahat aman tanpa
            merusak target konsistensimu, dan volume tidak akan digandakan
            setelah kembali lari.
          </p>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-foreground">
              Kondisi saat ini
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "sick", label: "Sedang Sakit / Demam" },
                  { id: "injured", label: "Nyeri / Pemulihan Cedera" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={recoveryReason === item.id}
                  onClick={() => setRecoveryReason(item.id)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    recoveryReason === item.id
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-foreground">
              Durasi jeda latihan
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([3, 5, 7] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={recoveryDays === d}
                  onClick={() => setRecoveryDays(d)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold tabular-nums transition-colors ${
                    recoveryDays === d
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {d} hari
                </button>
              ))}
            </div>
          </div>

          {recoveryReason === "injured" ? (
            <p className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs leading-relaxed text-foreground">
              Kalau nyeri tajam tidak membaik setelah beberapa hari istirahat,
              konsultasikan dengan fisioterapis atau tenaga medis sebelum
              kembali berlari.
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRecoveryOpen(false)}
              className="min-h-[44px]"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="default"
              onClick={handleRecoveryConfirm}
              disabled={pausingRecovery}
              className="min-h-[44px]"
            >
              {pausingRecovery ? "Menyimpan..." : "Aktifkan Jeda Aman"}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
