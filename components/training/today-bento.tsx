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
import type { ZoneRecheckAdvice } from "@/lib/training/zones";
import type { OptimalRunningWindow } from "@/services/weather.service";
import type {
  HeartRateRange,
  HrZonesSource,
  MorningWellnessSnapshot,
} from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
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
        <BentoCard
          variant={isRestDay ? "default" : "accent"}
          className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:col-span-7"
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
                    <span className="text-xs font-medium text-muted">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                <div>
                  <h2 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                    {copy.restDayTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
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
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-zone-easy px-2.5 py-1 text-xs font-bold text-ink">
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Selesai
                    </span>
                  ) : dashboard.currentWeek ? (
                    <span className="text-xs font-medium text-muted">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                {/* Big Hero Metric: Target Distance first, then title & duration */}
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-5xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-6xl">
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
                <div className="grid grid-cols-1 gap-4 border-y border-border py-4 sm:grid-cols-3">
                  {todayHrTarget ? (
                    <div>
                      <p className="text-lg font-extrabold text-foreground tabular-nums">
                        {todayHrTarget.minBpm}–{todayHrTarget.maxBpm}
                      </p>
                      <p className="text-xs text-muted">
                        Zona {todayHrTarget.zoneNumber} · denyut/menit
                        {hrZonesSource === "smartwatch_intervals"
                          ? " (Jam Tangan)"
                          : ""}
                      </p>
                    </div>
                  ) : null}

                  {session.targetPaceLowS !== null ? (
                    <div>
                      <p className="text-lg font-extrabold text-foreground tabular-nums">
                        {formatPaceWindowId(
                          session.targetPaceLowS,
                          session.targetPaceHighS,
                        )}
                      </p>
                      <p className="text-xs text-muted">Acuan kecepatan</p>
                    </div>
                  ) : null}

                  {session.targetRpe ? (
                    <div>
                      <p className="text-lg font-extrabold text-foreground tabular-nums">
                        {session.targetRpe}/10
                      </p>
                      <p className="text-xs text-muted">Skala Usaha dari 10</p>
                    </div>
                  ) : null}
                </div>

                <IntensityBar
                  sessionType={session.type}
                  structure={session.structure}
                  showLabels
                />
              </div>

              <div className="pt-1">
                <Link href={`/plan/${session.id}`} className="block">
                  <Button
                    type="button"
                    variant={isCompleted ? "secondary" : "primary"}
                    size="lg"
                    className="w-full gap-2"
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
        </BentoCard>

        {/* Right Side List: Coach Notes, Optimal Window, Morning Wellness, Zone Recheck, Weekly Consistency */}
        <aside className="divide-y divide-border lg:col-span-5">
          {/* 1. Catatan Coach */}
          <section className="space-y-2 pb-5">
            <div className="flex items-center gap-2">
              <MessageSquareText
                className="h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-foreground">
                {copy.coachTitle}
              </h3>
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
              <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                {morningWellness.sleepSecs !== null &&
                morningWellness.sleepSecs > 0 ? (
                  <div>
                    <p className="text-base font-bold text-foreground">
                      {(morningWellness.sleepSecs / 3600).toFixed(1)} jam
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-muted">
                      <Moon className="h-3 w-3" aria-hidden="true" />
                      Durasi tidur
                    </p>
                  </div>
                ) : null}
                {morningWellness.restingHrLatest !== null ? (
                  <div>
                    <p className="text-base font-bold text-foreground">
                      {morningWellness.restingHrLatest}
                    </p>
                    <p className="mt-0.5 text-muted">
                      Detak istirahat
                      {morningWellness.restingHrBaseline !== null
                        ? ` (rata ${morningWellness.restingHrBaseline})`
                        : ""}
                    </p>
                  </div>
                ) : null}
                {morningWellness.hrvRmssd !== null ? (
                  <div>
                    <p className="text-base font-bold text-foreground">
                      {Math.round(morningWellness.hrvRmssd)} ms
                    </p>
                    <p className="mt-0.5 text-muted">Variabilitas jantung</p>
                  </div>
                ) : null}
              </div>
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
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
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
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span>Lihat analitik &amp; tren detak jantung</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>

      {/* Bottom Editorial Strip: 7-Day Schedule (8 cols) + Weekly Volume Ring (4 cols) */}
      <section className="grid grid-cols-1 gap-8 border-t border-border pt-7 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
                className="text-xs font-semibold text-accent hover:underline"
              >
                Punya event lomba? Atur di Jadwal →
              </Link>
            ) : null}
          </div>

          <WeekStrip days={dashboard.weekStrip} />
        </div>

        <div className="flex items-center justify-between gap-5 border-t border-border pt-5 lg:col-span-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              {copy.weekVolumeTitle}
            </h2>
            <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
              {formatKmId(dashboard.weekCompletedKm)}{" "}
              <span className="text-sm font-medium text-muted">
                dari {formatKmId(dashboard.weekTargetKm)} km
              </span>
            </p>
          </div>

          <ProgressRing
            valuePct={dashboard.weekProgressPct}
            size={84}
            strokeWidth={7}
            label="Progres jarak minggu ini"
            centerTop={`${dashboard.weekProgressPct}%`}
            centerBottom="minggu"
          />
        </div>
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
