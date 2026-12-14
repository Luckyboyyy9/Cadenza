"use client";

import * as React from "react";
import { Gauge, Minus, Plus, Timer } from "lucide-react";
import { DurationInputs } from "@/components/onboarding/onboarding-fields";
import { formatPaceSecPerKmId } from "@/lib/training/progress";

interface TargetPreset {
  seconds: number;
  label: string;
}

function formatPresetClock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function getSuggestedTargetSeconds(distanceM: number): number {
  if (distanceM <= 6_500) return 1_800; // 30:00
  if (distanceM <= 12_500) return 3_600; // 1:00:00
  if (distanceM <= 25_000) return 7_200; // 2:00:00
  if (distanceM >= 38_000) return 15_300; // 4:15:00
  const km = Math.max(1, distanceM / 1000);
  return Math.round((km * 360) / 300) * 300;
}

function buildTargetPresets(distanceM: number): TargetPreset[] {
  if (Math.abs(distanceM - 5_000) <= 600) {
    return [
      { seconds: 1_320, label: "22:00" },
      { seconds: 1_500, label: "25:00" },
      { seconds: 1_800, label: "30:00" },
      { seconds: 2_100, label: "35:00" },
    ];
  }
  if (Math.abs(distanceM - 10_000) <= 800) {
    return [
      { seconds: 2_700, label: "45:00" },
      { seconds: 3_000, label: "50:00" },
      { seconds: 3_300, label: "55:00" },
      { seconds: 3_600, label: "1:00:00" },
    ];
  }
  if (Math.abs(distanceM - 21_097) <= 1_200) {
    return [
      { seconds: 6_300, label: "1:45:00" },
      { seconds: 7_200, label: "2:00:00" },
      { seconds: 8_100, label: "2:15:00" },
      { seconds: 9_000, label: "2:30:00" },
    ];
  }
  if (Math.abs(distanceM - 42_195) <= 1_500) {
    return [
      { seconds: 12_600, label: "3:30:00" },
      { seconds: 14_400, label: "4:00:00" },
      { seconds: 16_200, label: "4:30:00" },
      { seconds: 18_000, label: "5:00:00" },
    ];
  }
  const km = Math.max(3, distanceM / 1000);
  const pacesSec = [300, 345, 390, 435];
  const seen = new Set<number>();
  const dynamic: TargetPreset[] = [];
  for (const pace of pacesSec) {
    const rounded = Math.max(300, Math.round((km * pace) / 300) * 300);
    if (!seen.has(rounded)) {
      seen.add(rounded);
      dynamic.push({
        seconds: rounded,
        label: formatPresetClock(rounded),
      });
    }
  }
  return dynamic;
}

export interface TargetFinishTimeCardProps {
  idPrefix: string;
  enabled: boolean;
  onToggle: (nextEnabled: boolean) => void;
  totalSeconds: number;
  onChangeSeconds: (nextSeconds: number) => void;
  distanceM: number;
  title?: string;
  description?: string;
  hoursLabel?: string;
  minutesLabel?: string;
  secondsLabel?: string;
  className?: string;
}

export function TargetFinishTimeCard({
  idPrefix,
  enabled,
  onToggle,
  totalSeconds,
  onChangeSeconds,
  distanceM,
  title = "Punya target waktu finis?",
  description = "Opsional. Membantu estimasi pace lomba — tidak memaksa latihan terlalu keras sejak hari pertama.",
  hoursLabel = "Jam",
  minutesLabel = "Menit",
  secondsLabel = "Detik",
  className = "",
}: TargetFinishTimeCardProps) {
  const safeDistanceKm = Math.max(1, distanceM / 1000);
  const formattedDistKm = Number.isInteger(Math.round(safeDistanceKm * 10) / 10)
    ? String(Math.round(safeDistanceKm))
    : (Math.round(safeDistanceKm * 10) / 10).toFixed(1);
  const paceSecPerKm =
    totalSeconds > 0 ? Math.round(totalSeconds / safeDistanceKm) : null;
  const presets = React.useMemo(
    () => buildTargetPresets(distanceM),
    [distanceM],
  );
  const paceUnusual =
    paceSecPerKm !== null && (paceSecPerKm < 165 || paceSecPerKm > 900);

  return (
    <section
      className={`rounded-2xl border p-4 transition-colors ${
        enabled
          ? "border-primary/35 bg-surface shadow-[var(--shadow-card)]"
          : "border-border bg-surface"
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          onClick={() => onToggle(!enabled)}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
        >
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              enabled
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-surface-2 text-muted"
            }`}
          >
            <Timer className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                id={`${idPrefix}-title`}
                className="font-sans text-sm font-semibold text-foreground"
              >
                {title}
              </span>
              <span className="inline-flex items-center rounded-full border border-border bg-surface-2 px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider text-muted uppercase">
                Opsional
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {description}
            </p>
          </div>
        </div>

        <button
          id={`${idPrefix}-toggle`}
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby={`${idPrefix}-title`}
          onClick={() => onToggle(!enabled)}
          className="group inline-flex min-h-[44px] min-w-[52px] shrink-0 cursor-pointer items-center justify-end focus-visible:outline-none"
        >
          <span
            className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-surface ${
              enabled
                ? "border-primary bg-primary"
                : "border-border-strong/20 bg-surface-3"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform motion-reduce:transition-none ${
                enabled
                  ? "translate-x-6 bg-on-primary"
                  : "translate-x-1 bg-surface dark:bg-foreground/80"
              }`}
            />
          </span>
        </button>
      </div>

      {enabled ? (
        <div className="mt-4 space-y-3.5 border-t border-border pt-4">
          <DurationInputs
            idPrefix={idPrefix}
            totalSeconds={totalSeconds}
            onChange={(secs) => onChangeSeconds(Math.max(180, secs))}
            labels={{
              hours: hoursLabel,
              minutes: minutesLabel,
              seconds: secondsLabel,
            }}
          />

          {/* Live Race Pace Telemetry Readout */}
          {paceSecPerKm !== null ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                paceUnusual
                  ? "border-warning/40 bg-warning/10"
                  : "border-border bg-surface-2"
              }`}
            >
              <div className="flex items-center gap-2 text-xs text-muted">
                <Gauge
                  className={`h-4 w-4 shrink-0 ${
                    paceUnusual ? "text-warning-strong" : "text-primary"
                  }`}
                  aria-hidden="true"
                />
                <span>Estimasi pace target ({formattedDistKm} km)</span>
              </div>
              <span className="font-mono text-sm font-extrabold text-foreground tabular-nums">
                {formatPaceSecPerKmId(paceSecPerKm)}
              </span>
            </div>
          ) : null}

          {paceUnusual ? (
            <p className="text-[11px] leading-relaxed text-warning-strong">
              Angka ini tampak tidak biasa untuk jarak {formattedDistKm} km —
              pastikan kolom {hoursLabel}, {minutesLabel}, dan {secondsLabel}{" "}
              sudah sesuai.
            </p>
          ) : null}

          {/* Quick Presets + 1-minute fine tune */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-sans text-[11px] font-semibold tracking-wide text-muted uppercase">
                Pilihan cepat
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSeconds(Math.max(180, totalSeconds - 60))
                  }
                  aria-label="Kurangi 1 menit"
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-border bg-surface-2 px-3 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>1 menit</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSeconds(Math.min(43_199, totalSeconds + 60))
                  }
                  aria-label="Tambah 1 menit"
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-border bg-surface-2 px-3 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>1 menit</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {presets.map((preset) => {
                const active = Math.abs(totalSeconds - preset.seconds) < 1;
                return (
                  <button
                    key={preset.seconds}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeSeconds(preset.seconds)}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
