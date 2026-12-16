"use client";

import * as React from "react";
import { Droplets, MapPin, RefreshCw, Sun, Thermometer } from "lucide-react";
import { formatPaceWindowId } from "@/lib/i18n/training-ui";
import {
  adjustPaceForTropicalWeather,
  applyTropicalPaceAdjustment,
} from "@/lib/training/zones";
import type { CurrentDomicileWeather } from "@/services/weather.service";
import type { PaceRange } from "@/types/training";
import { StickerChip } from "@/components/ui/sticker-chip";

interface TropicalPaceCalculatorProps {
  fastSecPerKm: number;
  slowSecPerKm: number;
  targetRpe: number | null;
  initialWeather?: CurrentDomicileWeather | null;
}

const ONE_HOUR_MS = 3_600_000;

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
  initialWeather = null,
}: TropicalPaceCalculatorProps) {
  const [liveWeather, setLiveWeather] =
    React.useState<CurrentDomicileWeather | null>(initialWeather);
  const [tempC, setTempC] = React.useState(initialWeather?.tempC ?? 30);
  const [humidityPct, setHumidityPct] = React.useState(
    initialWeather?.humidityPct ?? 80,
  );
  const [refreshing, setRefreshing] = React.useState(false);
  const [acclimatized, setAcclimatized] = React.useState(false);
  const lastFetchMsRef = React.useRef<number>(initialWeather?.fetchedAtMs ?? 0);

  const applyWeatherPayload = React.useCallback(
    (weather: CurrentDomicileWeather) => {
      lastFetchMsRef.current = Date.now();
      setLiveWeather(weather);
      setTempC(weather.tempC);
      setHumidityPct(weather.humidityPct);
    },
    [],
  );

  const handleManualResetToLive = () => {
    setRefreshing(true);
    fetch("/api/weather/current", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as {
          weather?: CurrentDomicileWeather | null;
        };
        return json.weather ?? null;
      })
      .then((weather) => {
        if (weather) applyWeatherPayload(weather);
      })
      .catch(() => {
        // Keep last known readings cleanly when offline
      })
      .finally(() => setRefreshing(false));
  };

  React.useEffect(() => {
    let active = true;
    const syncWeatherFromServer = () => {
      fetch("/api/weather/current", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return null;
          const json = (await res.json()) as {
            weather?: CurrentDomicileWeather | null;
          };
          return json.weather ?? null;
        })
        .then((weather) => {
          if (active && weather) {
            applyWeatherPayload(weather);
          }
        })
        .catch(() => {
          // Keep last known readings cleanly when offline
        });
    };

    if (!initialWeather) {
      syncWeatherFromServer();
    } else if (lastFetchMsRef.current === 0) {
      lastFetchMsRef.current = Date.now();
    }

    const handleVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchMsRef.current >= ONE_HOUR_MS
      ) {
        syncWeatherFromServer();
      }
    };

    const intervalId = window.setInterval(syncWeatherFromServer, ONE_HOUR_MS);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [applyWeatherPayload, initialWeather]);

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
    <section className="space-y-3.5 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sun
              className="h-4 w-4 text-warning-strong dark:text-warning"
              aria-hidden="true"
            />
            <h3 className="text-base font-bold tracking-tight text-foreground">
              Kalkulator Pace Cuaca Tropis
            </h3>
          </div>
          {liveWeather ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  {liveWeather.cityLabel} · Otomatis tiap jam (
                  {liveWeather.updatedHourLabel})
                </span>
              </span>
              <button
                type="button"
                onClick={handleManualResetToLive}
                disabled={refreshing}
                aria-label="Perbarui data cuaca sekarang"
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>Perbarui</span>
              </button>
            </div>
          ) : (
            <p className="mt-0.5 text-[11px] text-muted">
              Nilai standar tropis · atur kota domisili di Profil untuk suhu
              otomatis per jam.
            </p>
          )}
        </div>
        <StickerChip variant={chipVariant} className="text-[11px]">
          {modeLabel}
        </StickerChip>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-l-4 border-border border-l-accent bg-surface-2 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Thermometer
              className="h-3.5 w-3.5 text-accent"
              aria-hidden="true"
            />
            <span>Suhu Udara</span>
          </div>
          <p className="mt-1 font-mono text-lg font-extrabold text-foreground tabular-nums">
            {tempC}°C
          </p>
        </div>

        <div className="rounded-xl border border-l-4 border-border border-l-secondary bg-surface-2 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Droplets
              className="h-3.5 w-3.5 text-secondary"
              aria-hidden="true"
            />
            <span>Kelembapan</span>
          </div>
          <p className="mt-1 font-mono text-lg font-extrabold text-foreground tabular-nums">
            {humidityPct}%
          </p>
          <p className="text-[11px] text-muted tabular-nums">
            Titik embun {dewPointC.toFixed(0)}°C
          </p>
        </div>
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-xs text-foreground">
        <input
          type="checkbox"
          checked={acclimatized}
          onChange={(e) => setAcclimatized(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-accent"
        />
        <span className="space-y-0.5">
          <span className="block font-semibold">
            Sudah aklimatisasi panas minimal 14 hari terakhir
          </span>
          <span className="block text-[11px] leading-snug text-muted">
            Centang jika sudah rutin lari di cuaca panas ≥ 14 hari; perlambatan
            pace akibat panas dikurangi.
          </span>
        </span>
      </label>

      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-surface-2 p-3">
        <div>
          <p className="text-xs font-medium text-muted">Target Asli</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-foreground tabular-nums">
            {formatPaceWindowId(fastSecPerKm, slowSecPerKm)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted">Pace Aman Cuaca Ini</p>
          <p className="mt-1 inline-block rounded-lg bg-accent px-2 py-0.5 font-mono text-sm font-bold text-on-accent tabular-nums">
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
    </section>
  );
}
