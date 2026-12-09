"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Coffee,
  Flame,
  MessageSquareText,
  Sparkles,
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
import type { HeartRateRange, HrZonesSource } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";
import { IntensityBar } from "./intensity-bar";
import { ProgressRing } from "./progress-ring";
import { WeekStrip } from "./week-strip";
import { ActivityImportSheet } from "@/components/integrations/activity-import-sheet";

interface TodayBentoProps {
  dashboard: TodayDashboardData;
  todayHrTarget?: HeartRateRange | null;
  hrZonesSource?: HrZonesSource;
  showOnboardingSuccess?: boolean;
}

export function TodayBento({
  dashboard,
  todayHrTarget = null,
  hrZonesSource,
  showOnboardingSuccess = false,
}: TodayBentoProps) {
  const copy = TRAINING_UI_COPY.today;
  const shownToastRef = React.useRef(false);
  const [importOpen, setImportOpen] = React.useState(false);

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
    <div className="space-y-3.5">
      <Toaster />

      {/* Top row: SessionHero (7 cols) + Streak & Konsistensi (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BentoCard
          variant={isRestDay ? "default" : "accent"}
          className="flex flex-col justify-between gap-4 lg:col-span-7"
        >
          {isRestDay ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <StickerChip variant="rest" className="gap-1.5">
                    <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.restDayBadge}
                  </StickerChip>
                  {dashboard.currentWeek ? (
                    <span className="font-mono text-xs font-semibold text-muted">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                <div>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-foreground">
                    {copy.restDayTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {copy.restDayBody}
                  </p>
                </div>

                <ul className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3 text-xs text-foreground">
                  {copy.restDayTips.map((tip) => (
                    <li key={tip} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                        aria-hidden="true"
                      />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {session ? (
                <Link
                  href={`/plan/${session.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  Lihat catatan pemulihan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StickerChip
                    variant={SESSION_TYPE_ZONE_VARIANT[session.type]}
                  >
                    {SESSION_TYPE_LABELS[session.type]}
                  </StickerChip>

                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-zone-easy px-2.5 py-1 font-mono text-xs font-bold text-ink">
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Selesai
                    </span>
                  ) : dashboard.currentWeek ? (
                    <span className="font-mono text-xs font-semibold text-muted">
                      {PHASE_LABELS[dashboard.currentWeek.phase]} · Minggu{" "}
                      {dashboard.currentWeek.weekIndex}
                    </span>
                  ) : null}
                </div>

                <div>
                  <p className="font-sans text-sm font-semibold text-muted">
                    {session.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-display text-4xl leading-none font-bold tracking-tight text-foreground tabular-nums">
                      {session.plannedDistanceM && session.plannedDistanceM > 0
                        ? formatMetersAsKmId(session.plannedDistanceM)
                        : formatDurationMinutesId(session.plannedDurationS)}
                    </span>
                    {session.plannedDistanceM &&
                    session.plannedDistanceM > 0 &&
                    session.plannedDurationS ? (
                      <span className="font-mono text-sm font-semibold text-muted tabular-nums">
                        ~{formatDurationMinutesId(session.plannedDurationS)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted tabular-nums">
                  {todayHrTarget ? (
                    <span>
                      Zona {todayHrTarget.zoneNumber}:{" "}
                      <strong className="text-foreground">
                        {todayHrTarget.minBpm}–{todayHrTarget.maxBpm}{" "}
                        denyut/menit
                      </strong>
                      {hrZonesSource === "smartwatch_intervals"
                        ? " (Jam Tangan)"
                        : ""}
                    </span>
                  ) : null}
                  <span>
                    Acuan:{" "}
                    <strong className="text-foreground">
                      {formatPaceWindowId(
                        session.targetPaceLowS,
                        session.targetPaceHighS,
                      )}
                    </strong>
                  </span>
                  {session.targetRpe ? (
                    <span>
                      Usaha{" "}
                      <strong className="text-foreground">
                        {session.targetRpe}/10
                      </strong>
                    </span>
                  ) : null}
                </div>

                <IntensityBar
                  sessionType={session.type}
                  structure={session.structure}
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

        {/* Right column: Streak & Konsistensi */}
        <div className="grid grid-cols-2 gap-4 lg:col-span-5 lg:grid-cols-1">
          <BentoCard className="flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
                {copy.streakLabel}
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-volt text-ink ring-1 ring-ink/15">
                <Flame className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-bold text-foreground tabular-nums">
                {dashboard.streakWeeks}
              </span>
              <span className="font-mono text-xs font-semibold text-muted">
                {copy.streakUnit}
              </span>
            </div>
            <p className="text-[11px] leading-snug text-muted">
              Cutback & rest day tetap menjaga streak.
            </p>
          </BentoCard>

          <BentoCard className="flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
                {copy.consistencyTitle}
              </span>
              <Sparkles className="h-4 w-4 text-secondary" aria-hidden="true" />
            </div>

            <div>
              <p className="font-display text-lg font-bold text-foreground">
                {dashboard.consistency.statusLabel}
              </p>
              <p className="font-mono text-[11px] text-muted tabular-nums">
                {dashboard.consistency.completedSessions} /{" "}
                {dashboard.consistency.elapsedSessions} sesi (
                {dashboard.consistency.consistencyPct}%)
              </p>
            </div>

            <div
              role="progressbar"
              aria-label={`Progress ${copy.consistencyTitle}`}
              aria-valuenow={dashboard.consistency.consistencyPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-surface-3"
            >
              <div
                style={{ width: `${dashboard.consistency.consistencyPct}%` }}
                className="h-full rounded-full bg-primary transition-all"
              />
            </div>

            <Link
              href="/progress"
              className="font-sans text-[11px] font-semibold text-primary hover:underline"
            >
              Lihat tren pace &amp; HR →
            </Link>
          </BentoCard>
        </div>
      </div>

      {/* CoachBubble (max 3 short sentences, zero emoji) */}
      <BentoCard variant="inset" className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zone-strength text-zone-strength-fg">
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="font-mono text-xs font-bold tracking-wider text-foreground uppercase">
            {copy.coachTitle}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-foreground">
          {dashboard.coachMessages.join(" ")}
        </p>
      </BentoCard>

      {/* Bottom Bento: WeekStrip (8 cols) + Weekly ProgressRing (4 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BentoCard className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              {copy.weekStripTitle}
            </h2>
            {dashboard.raceDaysRemaining !== null &&
            dashboard.raceDaysRemaining >= 0 ? (
              <StickerChip variant="volt">
                H-{dashboard.raceDaysRemaining} lomba
              </StickerChip>
            ) : null}
          </div>
          <WeekStrip days={dashboard.weekStrip} />
        </BentoCard>

        <BentoCard className="flex items-center justify-between gap-4 sm:flex-col sm:items-start lg:col-span-4">
          <div>
            <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              {copy.weekVolumeTitle}
            </h2>
            <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
              {formatKmId(dashboard.weekCompletedKm)} /{" "}
              {formatKmId(dashboard.weekTargetKm)} km
            </p>
          </div>

          <ProgressRing
            valuePct={dashboard.weekProgressPct}
            size={84}
            strokeWidth={8}
            label="Progres jarak minggu ini"
            centerTop={`${dashboard.weekProgressPct}%`}
            centerBottom="minggu"
          />
        </BentoCard>
      </div>

      {/* Smartwatch import & sync readiness bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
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
            variant="secondary"
            size="sm"
            onClick={() => setImportOpen(true)}
          >
            Impor Jam
          </Button>
          <Link
            href="/profile"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface-2 px-3 font-sans text-xs font-semibold text-foreground hover:bg-surface-3"
          >
            Smartwatch / Sync
          </Link>
        </div>
      </div>

      <ActivityImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
