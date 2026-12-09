import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { formatPaceSecPerKm, ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPlanSummary } from "@/lib/training/onboarding-schema";
import type { PaceZoneKey, TrainingPhase } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { StatBlock } from "@/components/ui/stat-block";
import { StickerChip } from "@/components/ui/sticker-chip";

interface StepSummaryProps {
  summary: OnboardingPlanSummary;
}

const PHASE_ORDER: TrainingPhase[] = ["base", "build", "peak", "taper"];

const ZONE_DISPLAY_ORDER: {
  key: PaceZoneKey;
  chipVariant: "easy" | "steady" | "tempo" | "hard" | "volt";
}[] = [
  { key: "easy", chipVariant: "easy" },
  { key: "marathon", chipVariant: "steady" },
  { key: "threshold", chipVariant: "tempo" },
  { key: "interval", chipVariant: "hard" },
];

export function StepSummary({ summary }: StepSummaryProps) {
  const copy = ONBOARDING_COPY.summary;
  const distanceKmLabel =
    summary.goalDistanceM === 21_097
      ? "21,1 km"
      : summary.goalDistanceM === 42_195
        ? "42,2 km"
        : `${Math.round((summary.goalDistanceM / 1000) * 10) / 10} km`;

  return (
    <div className="relative space-y-4">
      {/* Subtle celebratory burst elements (respects prefers-reduced-motion in CSS) */}
      <div aria-hidden="true" className="pointer-events-none relative h-0">
        <span className="cadenza-confetti-piece absolute -top-2 left-6 h-2.5 w-2.5 rounded-full bg-volt" />
        <span className="cadenza-confetti-piece absolute -top-3 left-1/3 h-2 w-4 rotate-12 rounded-sm bg-secondary" />
        <span className="cadenza-confetti-piece absolute -top-2 right-12 h-2.5 w-2.5 rounded-full bg-zone-easy" />
      </div>

      <BentoCard variant="accent" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="volt" className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {copy.badge}
          </StickerChip>
          <span className="font-mono text-xs font-semibold text-muted tabular-nums">
            {summary.startDate} → {summary.endDate}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-muted uppercase">
              Target Lomba / Blok
            </p>
            <p className="mt-1 font-display text-3xl font-bold tracking-tight text-foreground tabular-nums">
              {distanceKmLabel}
            </p>
          </div>
          {summary.zones.vdot ? (
            <div className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-right">
              <span className="block font-mono text-[10px] tracking-wider text-muted uppercase">
                Estimasi VDOT
              </span>
              <span className="font-mono text-sm font-bold text-foreground tabular-nums">
                {summary.zones.vdot}
              </span>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-border pt-4">
          <StatBlock
            label={copy.weeksUnit}
            value={summary.totalWeeks}
            unit="minggu"
          />
          <StatBlock
            label={copy.runsPerWeekUnit}
            value={summary.runsPerWeek}
            unit="kali"
          />
          <StatBlock
            label={copy.peakVolumeUnit}
            value={summary.peakWeekKm}
            unit="km"
          />
        </div>
      </BentoCard>

      <BentoCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            {copy.phaseBreakdownTitle}
          </h2>
          <Activity className="h-4 w-4 text-muted" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PHASE_ORDER.map((phase) => {
            const count = summary.phaseCounts[phase];
            return (
              <div
                key={phase}
                className="rounded-xl border border-border bg-surface-2 p-2.5 text-center"
              >
                <span className="block font-mono text-[11px] font-bold text-muted uppercase">
                  {copy.phaseLabels[phase]}
                </span>
                <span className="mt-1 block font-display text-lg font-bold text-foreground tabular-nums">
                  {count}
                </span>
                <span className="text-[11px] text-muted">minggu</span>
              </div>
            );
          })}
        </div>
      </BentoCard>

      <BentoCard className="space-y-3">
        <div>
          <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            {copy.zonesTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {copy.zoneSourceLabels[summary.zones.source]}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ZONE_DISPLAY_ORDER.map(({ key, chipVariant }) => {
            const zone = summary.zones.zones[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <StickerChip variant={chipVariant}>{zone.label}</StickerChip>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    RPE {zone.targetRpe[0]}–{zone.targetRpe[1]}
                  </p>
                </div>
                <div className="text-right font-mono text-xs font-bold text-foreground tabular-nums">
                  {summary.zones.source === "rpe_fallback"
                    ? `RPE ${zone.targetRpe[0]}–${zone.targetRpe[1]}`
                    : `${formatPaceSecPerKm(zone.fastSecPerKm)} – ${formatPaceSecPerKm(zone.slowSecPerKm)}`}
                </div>
              </div>
            );
          })}
        </div>
      </BentoCard>

      {summary.parqFlagged ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-border-strong/30 bg-surface p-4"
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
        <BentoCard variant="inset" className="space-y-2">
          <p className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            {copy.warningsTitle}
          </p>
          <ul className="space-y-1.5 text-xs leading-relaxed text-foreground">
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
