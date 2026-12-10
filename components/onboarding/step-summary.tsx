import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  HeartPulse,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { formatPaceSecPerKm, ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import type { OnboardingPlanSummary } from "@/lib/training/onboarding-schema";
import type { PaceZoneKey, TrainingPhase } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";

interface StepSummaryProps {
  summary: OnboardingPlanSummary;
}

const PHASE_ORDER: TrainingPhase[] = ["base", "build", "peak", "taper"];

const PHASE_META: Record<
  TrainingPhase,
  { dotClass: string; barClass: string; desc: string }
> = {
  base: {
    dotClass: "bg-zone-easy-strong dark:bg-zone-easy",
    barClass: "bg-zone-easy-strong dark:bg-zone-easy",
    desc: "Bangun daya tahan santai",
  },
  build: {
    dotClass: "bg-primary",
    barClass: "bg-primary",
    desc: "Tingkatkan jarak & ritme",
  },
  peak: {
    dotClass: "bg-zone-tempo-strong dark:bg-zone-tempo",
    barClass: "bg-zone-tempo-strong dark:bg-zone-tempo",
    desc: "Latihan paling matang",
  },
  taper: {
    dotClass: "bg-secondary",
    barClass: "bg-secondary",
    desc: "Pulihkan tenaga jelang lomba",
  },
};

const ZONE_ROWS: Array<{
  key: PaceZoneKey;
  title: string;
  cue: string;
  barClass: string;
  badgeClass: string;
}> = [
  {
    key: "easy",
    title: "Lari Santai",
    cue: "Bisa mengobrol lancar tanpa terengah-engah",
    barClass: "bg-zone-easy-strong dark:bg-zone-easy",
    badgeClass:
      "border-zone-easy-strong/30 bg-zone-easy/15 text-zone-easy-strong dark:text-zone-easy",
  },
  {
    key: "marathon",
    title: "Lari Stabil",
    cue: "Napas teratur dengan ritme mantap jarak menengah",
    barClass: "bg-zone-steady-strong dark:bg-zone-steady",
    badgeClass:
      "border-zone-steady-strong/30 bg-zone-steady/15 text-zone-steady-strong dark:text-zone-steady",
  },
  {
    key: "threshold",
    title: "Lari Tempo",
    cue: "Cukup menantang, hanya bisa ucap beberapa kata",
    barClass: "bg-zone-tempo-strong dark:bg-zone-tempo",
    badgeClass:
      "border-zone-tempo-strong/30 bg-zone-tempo/15 text-zone-tempo-strong dark:text-zone-tempo",
  },
  {
    key: "interval",
    title: "Lari Cepat",
    cue: "Kecepatan tinggi singkat dengan jeda jalan atau joging",
    barClass: "bg-zone-hard-strong dark:bg-zone-hard",
    badgeClass:
      "border-zone-hard-strong/30 bg-zone-hard/15 text-zone-hard-strong dark:text-zone-hard",
  },
];

function formatEffortRange(range: [number, number]): string {
  if (range[0] === range[1]) {
    return `Usaha ${range[0]}/10`;
  }
  return `Usaha ${range[0]}–${range[1]}/10`;
}

export function StepSummary({ summary }: StepSummaryProps) {
  const copy = ONBOARDING_COPY.summary;
  const isHeartRateMode =
    (summary.zones.trainingMode ?? "heart_rate") === "heart_rate";

  const distanceKmLabel =
    summary.goalDistanceM === 21_097
      ? "21,1 km"
      : summary.goalDistanceM === 42_195
        ? "42,2 km"
        : `${Math.round((summary.goalDistanceM / 1000) * 10) / 10} km`;

  const activePhases = PHASE_ORDER.filter(
    (phase) => summary.phaseCounts[phase] > 0,
  );
  const totalPhaseWeeks = Math.max(
    1,
    activePhases.reduce((sum, phase) => sum + summary.phaseCounts[phase], 0),
  );

  const easyZone = summary.zones.zones.easy;

  return (
    <div className="relative space-y-5">
      {/* Subtle celebratory burst elements (respects prefers-reduced-motion in CSS) */}
      <div aria-hidden="true" className="pointer-events-none relative h-0">
        <span className="cadenza-confetti-piece absolute -top-2 left-6 h-2 w-2 rounded-full bg-primary" />
        <span className="cadenza-confetti-piece absolute -top-3 left-1/3 h-2 w-3.5 rotate-12 rounded-sm bg-secondary" />
        <span className="cadenza-confetti-piece absolute -top-2 right-12 h-2 w-2 rounded-full bg-zone-easy" />
      </div>

      {/* Hero Summary Card */}
      <BentoCard variant="accent" className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.badge}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted tabular-nums">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {formatIsoDateShortId(summary.startDate)} –{" "}
              {formatIsoDateShortId(summary.endDate)}
            </span>
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-muted">
                {summary.eventName
                  ? summary.eventName
                  : "Program Lari Terpersonalisasi"}
              </p>
              <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                {summary.surface === "trail"
                  ? `Trail (Lintas Alam)${summary.elevationGainM ? ` · Total Tanjakan ${summary.elevationGainM} m` : ""}${summary.maxAltitudeM ? ` · Maks ${summary.maxAltitudeM} mdpl` : ""}`
                  : "Road (Jalan Raya)"}
              </span>
              {summary.secondaryRacesCount > 0 ? (
                <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  +{summary.secondaryRacesCount} Lomba Sisipan
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-3xl font-bold tracking-tight text-foreground tabular-nums sm:text-4xl">
              Target {distanceKmLabel}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-foreground sm:self-auto">
            {isHeartRateMode ? (
              <>
                <HeartPulse
                  className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
                  aria-hidden="true"
                />
                <span>Panduan Detak Jantung</span>
              </>
            ) : (
              <>
                <Timer className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Panduan Kecepatan</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-surface-2/70">
          <div className="px-3 py-3.5 sm:px-4">
            <p className="text-[11px] font-medium text-muted">
              {copy.weeksUnit}
            </p>
            <p className="mt-1 flex items-baseline gap-1 text-foreground tabular-nums">
              <span className="text-xl font-bold sm:text-2xl">
                {summary.totalWeeks}
              </span>
              <span className="text-xs text-muted">minggu</span>
            </p>
          </div>

          <div className="px-3 py-3.5 sm:px-4">
            <p className="text-[11px] font-medium text-muted">
              {copy.runsPerWeekUnit}
            </p>
            <p className="mt-1 flex items-baseline gap-1 text-foreground tabular-nums">
              <span className="text-xl font-bold sm:text-2xl">
                {summary.runsPerWeek}
              </span>
              <span className="text-xs text-muted">kali</span>
            </p>
          </div>

          <div className="px-3 py-3.5 sm:px-4">
            <p className="text-[11px] font-medium text-muted">
              {copy.peakVolumeUnit}
            </p>
            <p className="mt-1 flex items-baseline gap-1 text-foreground tabular-nums">
              <span className="text-xl font-bold sm:text-2xl">
                {summary.peakWeekKm.toFixed(1).replace(".", ",")}
              </span>
              <span className="text-xs text-muted">km</span>
            </p>
          </div>
        </div>
      </BentoCard>

      {/* Proportional Phase Roadmap Card (omits 0-week phases cleanly) */}
      <BentoCard className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              {copy.phaseBreakdownTitle}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Kenaikan jarak diatur bertahap agar otot dan sendi sempat
              beradaptasi.
            </p>
          </div>
          <Activity
            className="h-4 w-4 shrink-0 text-muted"
            aria-hidden="true"
          />
        </div>

        {/* Visual proportional bar */}
        <div
          aria-hidden="true"
          className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-surface-3 p-0.5"
        >
          {activePhases.map((phase) => {
            const pct = (summary.phaseCounts[phase] / totalPhaseWeeks) * 100;
            return (
              <div
                key={phase}
                style={{ width: `${pct}%` }}
                className={`h-full rounded-full ${PHASE_META[phase].barClass}`}
              />
            );
          })}
        </div>

        <div
          className={`grid gap-2.5 ${
            activePhases.length <= 2
              ? "grid-cols-2"
              : activePhases.length === 3
                ? "grid-cols-1 sm:grid-cols-3"
                : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {activePhases.map((phase) => {
            const count = summary.phaseCounts[phase];
            const meta = PHASE_META[phase];
            return (
              <div
                key={phase}
                className="rounded-xl border border-border bg-surface-2/70 p-3.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-foreground">
                    {copy.phaseLabels[phase]}
                  </span>
                </div>
                <p className="mt-2 flex items-baseline gap-1 text-foreground tabular-nums">
                  <span className="text-xl font-bold">{count}</span>
                  <span className="text-xs text-muted">minggu</span>
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                  {meta.desc}
                </p>
              </div>
            );
          })}
        </div>
      </BentoCard>

      {/* Heart Rate + Pace Training Zones Card */}
      <BentoCard className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              {copy.zonesTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {isHeartRateMode
                ? "Utamakan rentang detak jantung di setiap sesi. Kecepatan di bawah adalah perkiraan fleksibel yang boleh melambat saat cuaca panas."
                : copy.zoneSourceLabels[summary.zones.source]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {summary.zones.hrMax ? (
              <span className="rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted tabular-nums">
                Detak Maksimal {summary.zones.hrMax}
              </span>
            ) : null}
            {summary.zones.hrZonesSource === "smartwatch_intervals" ? (
              <span className="rounded-lg border border-zone-easy-strong/30 bg-zone-easy/10 px-2.5 py-1 text-[11px] font-semibold text-zone-easy-strong dark:text-zone-easy">
                Sesuai Smartwatch
              </span>
            ) : summary.zones.hrZonesSource === "custom" ? (
              <span className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                Zona Disesuaikan
              </span>
            ) : null}
          </div>
        </div>

        <div className="space-y-2.5">
          {ZONE_ROWS.map((row) => {
            const zone = summary.zones.zones[row.key];
            const paceLabel =
              summary.zones.source === "rpe_fallback" &&
              !(row.key === "easy" && summary.zones.easyPaceCalibrated)
                ? formatEffortRange(zone.targetRpe)
                : `${formatPaceSecPerKm(zone.fastSecPerKm)} – ${formatPaceSecPerKm(zone.slowSecPerKm)}`;
            const hrLabel = zone.targetHr
              ? `${zone.targetHr.minBpm}–${zone.targetHr.maxBpm} denyut/menit`
              : null;

            return (
              <div
                key={row.key}
                className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface-2/70 p-3.5 sm:flex-row sm:items-stretch sm:justify-between sm:gap-3"
              >
                <div className="flex min-w-0 items-stretch gap-3">
                  <span
                    className={`w-1 shrink-0 rounded-full ${row.barClass}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {row.title}
                      </span>
                      {zone.targetHr ? (
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${row.badgeClass}`}
                        >
                          Zona {zone.targetHr.zoneNumber}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs leading-snug text-muted">
                      {row.cue} · {formatEffortRange(zone.targetRpe)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border/60 pt-2 tabular-nums sm:shrink-0 sm:flex-col sm:items-end sm:justify-center sm:border-t-0 sm:pt-0 sm:text-right">
                  {isHeartRateMode && hrLabel ? (
                    <>
                      <span className="text-sm font-bold text-foreground">
                        {hrLabel}
                      </span>
                      <span className="text-[11px] text-muted sm:mt-0.5">
                        Acuan {paceLabel}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-bold text-foreground">
                        {paceLabel}
                      </span>
                      {hrLabel ? (
                        <span className="text-[11px] text-muted sm:mt-0.5">
                          {hrLabel}
                        </span>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isHeartRateMode && easyZone.targetHr ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-zone-easy-strong/25 bg-zone-easy/10 p-3.5 text-xs leading-relaxed text-foreground">
            <HeartPulse
              className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold">
                Tips lari santai berbasis detak jantung:
              </strong>{" "}
              jaga detak jantung di{" "}
              <span className="font-semibold tabular-nums">
                {easyZone.targetHr.minBpm}–{easyZone.targetHr.maxBpm}{" "}
                denyut/menit
              </span>
              . Jika cuaca panas membuat kecepatanmu turun ke 9:00/km atau perlu
              jalan kaki sebentar, tetap ikuti detak jantung agar daya tahan
              jantungmu naik dan detak jantung makin adem dari minggu ke minggu.
            </p>
          </div>
        ) : null}
      </BentoCard>

      {summary.parqFlagged ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-warning-strong/30 bg-surface p-4"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning text-ink">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <p className="text-xs leading-relaxed text-foreground">
            {copy.parqReminder}
          </p>
        </div>
      ) : null}

      {summary.warnings.length > 0 ? (
        <BentoCard variant="inset" className="space-y-2.5 p-4">
          <p className="text-xs font-bold text-foreground">
            {copy.warningsTitle}
          </p>
          <ul className="space-y-2 text-xs leading-relaxed text-muted">
            {summary.warnings.map((warning) => (
              <li key={warning} className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>{warning}</span>
              </li>
            ))}
          </ul>
        </BentoCard>
      ) : null}
    </div>
  );
}
