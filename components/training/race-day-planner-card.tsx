"use client";

import * as React from "react";
import {
  AlertTriangle,
  Backpack,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Droplets,
  Mountain,
  ShieldAlert,
} from "lucide-react";
import { buildRaceDayPlan } from "@/lib/training/race-planner";
import type { HeartRateRange, RaceSurface } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";

interface RaceDayPlannerCardProps {
  distanceM: number;
  plannedDurationS: number;
  surface: RaceSurface;
  elevationGainM?: number | null;
  maxAltitudeM?: number | null;
  targetTimeS?: number | null;
  predictedExpectedS?: number | null;
  targetHr?: HeartRateRange | null;
  isHardRace?: boolean;
}

export function RaceDayPlannerCard({
  distanceM,
  plannedDurationS,
  surface,
  elevationGainM,
  maxAltitudeM,
  targetTimeS,
  predictedExpectedS,
  targetHr,
  isHardRace = true,
}: RaceDayPlannerCardProps) {
  const plan = React.useMemo(
    () =>
      buildRaceDayPlan({
        distanceM,
        plannedDurationS,
        surface,
        elevationGainM,
        maxAltitudeM,
        targetTimeS,
        predictedExpectedS,
        targetHr,
        isHardRace,
      }),
    [
      distanceM,
      plannedDurationS,
      surface,
      elevationGainM,
      maxAltitudeM,
      targetTimeS,
      predictedExpectedS,
      targetHr,
      isHardRace,
    ],
  );

  return (
    <BentoCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            Perencana Hari Lomba & Persiapan
          </h3>
        </div>
        <StickerChip variant="volt" className="px-2 py-0.5 text-[10px]">
          {plan.surface === "trail"
            ? "Trail (Lintas Alam)"
            : "Road (Jalan Raya)"}{" "}
          · {plan.distanceKmLabel}
        </StickerChip>
      </div>

      {/* Segment Pacing / Effort Strategy (FR-51) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
            Strategi Segmen ({plan.estimatedDurationLabel})
          </p>
          {plan.paceSourceLabel ? (
            <span className="text-[11px] font-medium text-muted">
              {plan.paceSourceLabel}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {plan.segments.map((seg) => (
            <div
              key={seg.phaseLabel}
              className="rounded-xl border border-border bg-surface-2 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">
                  {seg.phaseLabel}
                </span>
                <span className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted tabular-nums">
                  {seg.distanceRangeLabel}
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-muted">
                {seg.guidance}
              </p>
              <p className="mt-2 font-mono text-[11px] font-semibold text-foreground tabular-nums">
                {seg.rpeLabel}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Hydration & Nutrition Conservative Ranges (FR-52) */}
      <div className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-3.5 text-xs">
        <div className="flex items-center gap-2">
          <Droplets className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="font-mono text-[11px] font-bold tracking-wider text-foreground uppercase">
            Rentang Hidrasi & Energi (Non-Medis)
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <span className="block text-[10px] text-muted">Cairan / jam</span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-foreground tabular-nums">
              {plan.nutrition.hydrationRangeMlPerHourLabel}
            </span>
          </div>
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <span className="block text-[10px] text-muted">Karbohidrat</span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-foreground tabular-nums">
              {plan.nutrition.carbsRangeGramsPerHourLabel}
            </span>
          </div>
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <span className="block text-[10px] text-muted">Natrium</span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-foreground tabular-nums">
              {plan.nutrition.sodiumRangeMgPerHourLabel}
            </span>
          </div>
        </div>
        <p className="leading-relaxed text-foreground">
          {plan.nutrition.intervalSchedule}
        </p>
        <p className="leading-relaxed text-muted">
          {plan.nutrition.fuelingTip}
        </p>
        <p className="text-[11px] text-muted">
          {plan.nutrition.sourceCitation}
        </p>
        <ul className="space-y-1.5 border-t border-border pt-2.5 text-[11px] text-foreground">
          {plan.safetyWarnings.map((warn) => (
            <li key={warn} className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-strong dark:text-warning"
                aria-hidden="true"
              />
              <span>{warn}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* H-7 to H-1 Countdown Checklist (FR-51) */}
      <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3.5 text-xs">
        <div className="flex items-center gap-2">
          <ClipboardCheck
            className="h-4 w-4 text-secondary"
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-bold tracking-wider text-foreground uppercase">
            Daftar Persiapan H-7 sampai Hari H
          </span>
        </div>
        <ul className="space-y-2">
          {plan.prepChecklist.map((item) => (
            <li key={item.window} className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div>
                <span className="font-mono font-bold text-foreground">
                  {item.window}:{" "}
                </span>
                <span className="text-muted">{item.text}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Trail/Ultra Mandatory Gear & Altitude Adaptation >= 2,000m (FR-52) */}
      {plan.trailGear.length > 0 || plan.altitudeGuidance ? (
        <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-3.5 text-xs">
          {plan.trailGear.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Backpack className="h-4 w-4 text-primary" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold tracking-wider text-foreground uppercase">
                  Perlengkapan Wajib / Disarankan Trail & Ultra
                </span>
              </div>
              <ul className="space-y-1.5 text-muted">
                {plan.trailGear.map((gear) => (
                  <li key={gear} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                      aria-hidden="true"
                    />
                    <span>{gear}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {plan.altitudeGuidance ? (
            <div className="space-y-2 border-t border-border pt-2.5">
              <div className="flex items-center gap-2">
                <Mountain
                  className="h-4 w-4 text-warning-strong dark:text-warning"
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] font-bold tracking-wider text-foreground uppercase">
                  Panduan Adaptasi Ketinggian (≥ 2.000 mdpl)
                </span>
              </div>
              <p className="leading-relaxed text-muted">
                {plan.altitudeGuidance}
              </p>
              {plan.altitudeDangerSigns ? (
                <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-surface p-2.5 text-foreground">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">
                    {plan.altitudeDangerSigns}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-[11px] leading-relaxed text-muted">
        <ShieldAlert
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-strong dark:text-warning"
          aria-hidden="true"
        />
        <span>{plan.disclaimer}</span>
      </div>
    </BentoCard>
  );
}
