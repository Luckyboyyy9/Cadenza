import * as React from "react";
import { Check } from "lucide-react";

interface SelectableCardProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  badge?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function SelectableCard({
  selected,
  onSelect,
  title,
  description,
  badge,
  icon,
  className = "",
}: SelectableCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group flex min-h-[56px] w-full cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none ${
        selected
          ? "border-primary bg-surface-2 shadow-[var(--shadow-card)]"
          : "border-border bg-surface hover:border-border-strong/30 hover:bg-surface-2"
      } ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              selected
                ? "border-primary/40 bg-primary text-on-primary"
                : "border-border bg-surface-2 text-muted"
            }`}
          >
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-sans text-base font-bold text-foreground">
              {title}
            </span>
            {badge ? (
              <span className="rounded-md border border-border bg-surface-3 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                {badge}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
          selected
            ? "border-primary bg-primary text-on-primary"
            : "border-border bg-surface-2 text-transparent"
        }`}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>
    </button>
  );
}

interface RangeSliderFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unitLabel: string;
  valueText: string;
  hint?: string;
  onChange: (nextValue: number) => void;
}

export function RangeSliderField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unitLabel,
  valueText,
  hint,
  onChange,
}: RangeSliderFieldProps) {
  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="font-sans text-sm font-semibold text-foreground"
        >
          {label}
        </label>
        <div className="flex items-baseline gap-1 font-mono tabular-nums">
          <span className="font-display text-xl font-bold text-foreground">
            {value}
          </span>
          <span className="text-xs font-semibold text-muted">{unitLabel}</span>
        </div>
      </div>

      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-valuetext={valueText}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(Number(event.target.value))}
        style={
          {
            "--slider-progress": `${pct}%`,
          } as React.CSSProperties
        }
        className="cadenza-range mt-2"
      />

      <div className="flex items-center justify-between font-mono text-[11px] text-muted tabular-nums">
        <span>
          {min} {unitLabel}
        </span>
        <span>
          {max} {unitLabel}
        </span>
      </div>

      {hint ? (
        <p id={`${id}-hint`} className="mt-2 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface DurationInputsProps {
  idPrefix: string;
  totalSeconds: number;
  onChange: (nextSeconds: number) => void;
  showHours?: boolean;
  labels: { hours: string; minutes: string; seconds: string };
}

export function DurationInputs({
  idPrefix,
  totalSeconds,
  onChange,
  showHours = true,
  labels,
}: DurationInputsProps) {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const hours = showHours ? Math.floor(safeSeconds / 3600) : 0;
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const updateParts = (h: number, m: number, s: number) => {
    const cleanH = Math.max(0, Math.min(11, Number.isFinite(h) ? h : 0));
    const cleanM = Math.max(0, Math.min(59, Number.isFinite(m) ? m : 0));
    const cleanS = Math.max(0, Math.min(59, Number.isFinite(s) ? s : 0));
    onChange(cleanH * 3600 + cleanM * 60 + cleanS);
  };

  return (
    <div
      className={`grid gap-2.5 ${showHours ? "grid-cols-3" : "grid-cols-2"}`}
    >
      {showHours ? (
        <div>
          <label
            htmlFor={`${idPrefix}-h`}
            className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-muted uppercase"
          >
            {labels.hours}
          </label>
          <input
            id={`${idPrefix}-h`}
            type="number"
            inputMode="numeric"
            min={0}
            max={11}
            value={hours}
            onChange={(e) =>
              updateParts(Number(e.target.value), minutes, seconds)
            }
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-base font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          />
        </div>
      ) : null}

      <div>
        <label
          htmlFor={`${idPrefix}-m`}
          className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-muted uppercase"
        >
          {labels.minutes}
        </label>
        <input
          id={`${idPrefix}-m`}
          type="number"
          inputMode="numeric"
          min={0}
          max={showHours ? 59 : 480}
          value={showHours ? minutes : Math.floor(safeSeconds / 60)}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (showHours) {
              updateParts(hours, val, seconds);
            } else {
              const clampedM = Math.max(0, Math.min(480, val || 0));
              onChange(clampedM * 60 + seconds);
            }
          }}
          className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-base font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-s`}
          className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-muted uppercase"
        >
          {labels.seconds}
        </label>
        <input
          id={`${idPrefix}-s`}
          type="number"
          inputMode="numeric"
          min={0}
          max={59}
          value={seconds}
          onChange={(e) =>
            updateParts(
              hours,
              showHours ? minutes : Math.floor(safeSeconds / 60),
              Number(e.target.value),
            )
          }
          className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-base font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        />
      </div>
    </div>
  );
}
