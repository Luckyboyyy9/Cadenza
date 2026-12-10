"use client";

import * as React from "react";
import { Droplets, Sun, Thermometer } from "lucide-react";
import { formatPaceWindowId } from "@/lib/i18n/training-ui";
import {
  adjustPaceForTropicalWeather,
  applyTropicalPaceAdjustment,
} from "@/lib/training/zones";
import type { PaceRange } from "@/types/training";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";

interface TropicalPaceCalculatorProps {
  fastSecPerKm: number;
  slowSecPerKm: number;
  targetRpe: number | null;
}

/** Converts air temperature (°C) and relative humidity (%) to approximate dew point (°C). */
export function calculateDewPointFromHumidity(
  tempC: number,
  humidityPct: number,
): number {
  const clampedRh = Math.max(20, Math.min(100, humidityPct));
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(clampedRh / 100) + (a * tempC) / (b + tempC);
  return Math.round(((b * gamma) / (a - gamma)) * 10) / 10;
}

export function TropicalPaceCalculator({
  fastSecPerKm,
  slowSecPerKm,
  targetRpe,
}: TropicalPaceCalculatorProps) {
  const [tempC, setTempC] = React.useState(30);
  const [humidityPct, setHumidityPct] = React.useState(80);
  const [acclimatized, setAcclimatized] = React.useState(false);

  const dewPointC = React.useMemo(
    () => calculateDewPointFromHumidity(tempC, humidityPct),
    [tempC, humidityPct],
  );

  const adjustment = React.useMemo(
    () => adjustPaceForTropicalWeather(tempC, dewPointC),
    [tempC, dewPointC],
  );

  const basePace: PaceRange = React.useMemo(
    () => ({
      fastSecPerKm,
      slowSecPerKm,
      targetRpe: [targetRpe ?? 5, targetRpe ?? 6],
      label: "Sesi Hari Ini",
      purpose: "Target sesi",
    }),
    [fastSecPerKm, slowSecPerKm, targetRpe],
  );

  const adjustedPace = React.useMemo(
    () => applyTropicalPaceAdjustment(basePace, adjustment, { acclimatized }),
    [basePace, adjustment, acclimatized],
  );

  const chipVariant =
    adjustment.recommendedMode === "rpe_priority"
      ? "hard"
      : adjustment.recommendedMode === "pace_relaxed"
        ? "tempo"
        : "easy";

  const modeLabel =
    adjustment.recommendedMode === "rpe_priority"
      ? "Fokus Skala Usaha"
      : adjustment.recommendedMode === "pace_relaxed"
        ? `Perlambat ${adjustment.slowdownPctLow}–${adjustment.slowdownPctHigh}%`
        : "Pace Normal";

  return (
    <BentoCard className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sun
            className="h-4 w-4 text-warning-strong dark:text-warning"
            aria-hidden="true"
          />
          <h3 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            Kalkulator Pace Cuaca Tropis
          </h3>
        </div>
        <StickerChip variant={chipVariant} className="text-[11px]">
          {modeLabel}
        </StickerChip>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="tropical-temp"
              className="inline-flex items-center gap-1.5 font-semibold text-foreground"
            >
              <Thermometer
                className="h-3.5 w-3.5 text-muted"
                aria-hidden="true"
              />
              <span>Suhu Udara</span>
            </label>
            <span className="font-mono font-bold text-foreground tabular-nums">
              {tempC}°C
            </span>
          </div>
          <input
            id="tropical-temp"
            type="range"
            min={20}
            max={38}
            step={1}
            value={tempC}
            onChange={(e) => setTempC(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-primary"
          />
        </div>

        <div className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="tropical-humidity"
              className="inline-flex items-center gap-1.5 font-semibold text-foreground"
            >
              <Droplets className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Kelembapan (RH)</span>
            </label>
            <span className="font-mono font-bold text-foreground tabular-nums">
              {humidityPct}% (Titik Embun {dewPointC.toFixed(0)}°C)
            </span>
          </div>
          <input
            id="tropical-humidity"
            type="range"
            min={45}
            max={98}
            step={1}
            value={humidityPct}
            onChange={(e) => setHumidityPct(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-secondary"
          />
        </div>
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs text-foreground">
        <input
          type="checkbox"
          checked={acclimatized}
          onChange={(e) => setAcclimatized(e.target.checked)}
          className="h-4 w-4 rounded accent-primary"
        />
        <span>Sudah aklimatisasi panas minimal 14 hari terakhir</span>
      </label>

      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-surface-2 p-3">
        <div>
          <p className="font-mono text-[10px] text-muted uppercase">
            Target Asli
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-foreground tabular-nums">
            {formatPaceWindowId(fastSecPerKm, slowSecPerKm)}
          </p>
        </div>
        <div>
          <p className="font-mono text-[10px] text-muted uppercase">
            Pace Aman Cuaca Ini
          </p>
          <p className="mt-1 inline-block rounded-lg bg-primary px-2 py-0.5 font-mono text-sm font-bold text-on-primary tabular-nums">
            {formatPaceWindowId(
              adjustedPace.fastSecPerKm,
              adjustedPace.slowSecPerKm,
            )}
          </p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        {adjustment.guidance}
      </p>
    </BentoCard>
  );
}
