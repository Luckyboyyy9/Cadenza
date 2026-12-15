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
  const [isManualOverride, setIsManualOverride] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [acclimatized, setAcclimatized] = React.useState(false);
  const lastFetchMsRef = React.useRef<number>(initialWeather?.fetchedAtMs ?? 0);
  const isManualRef = React.useRef(false);

  const applyWeatherPayload = React.useCallback(
    (weather: CurrentDomicileWeather, forceOverride: boolean) => {
      lastFetchMsRef.current = Date.now();
      setLiveWeather(weather);
      if (forceOverride || !isManualRef.current) {
        setTempC(weather.tempC);
        setHumidityPct(weather.humidityPct);
        setIsManualOverride(false);
        isManualRef.current = false;
      }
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
        if (weather) applyWeatherPayload(weather, true);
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
            applyWeatherPayload(weather, false);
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
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {isManualOverride
                  ? `Simulasi manual · ${liveWeather.cityLabel} saat ini ${liveWeather.tempC}°C (${liveWeather.humidityPct}%)`
                  : `${liveWeather.cityLabel} · Otomatis tiap jam (${liveWeather.updatedHourLabel})`}
              </span>
            </p>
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

      {isManualOverride && liveWeather ? (
        <button
          type="button"
          onClick={handleManualResetToLive}
          disabled={refreshing}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>
            Gunakan Cuaca Saat Ini ({liveWeather.cityLabel}: {liveWeather.tempC}
            °C · {liveWeather.humidityPct}%)
          </span>
        </button>
      ) : null}

      <div className="grid grid-cols-1 gap-2.5">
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
            min={15}
            max={42}
            step={1}
            value={tempC}
            onChange={(e) => {
              setTempC(Number(e.target.value));
              isManualRef.current = true;
              setIsManualOverride(true);
            }}
            className="h-2 w-full cursor-pointer accent-accent"
          />
        </div>

        <div className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="tropical-humidity"
              className="inline-flex items-center gap-1.5 font-semibold text-foreground"
            >
              <Droplets className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Kelembapan Udara</span>
            </label>
            <span className="font-mono font-bold text-foreground tabular-nums">
              {humidityPct}% · Embun {dewPointC.toFixed(0)}°C
            </span>
          </div>
          <input
            id="tropical-humidity"
            type="range"
            min={30}
            max={100}
            step={1}
            value={humidityPct}
            onChange={(e) => {
              setHumidityPct(Number(e.target.value));
              isManualRef.current = true;
              setIsManualOverride(true);
            }}
            className="h-2 w-full cursor-pointer accent-secondary"
          />
        </div>
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs text-foreground">
        <input
          type="checkbox"
          checked={acclimatized}
          onChange={(e) => setAcclimatized(e.target.checked)}
          className="h-4 w-4 rounded accent-accent"
        />
        <span>Sudah aklimatisasi panas minimal 14 hari terakhir</span>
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
