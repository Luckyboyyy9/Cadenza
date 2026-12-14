"use client";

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

type DurationField = "h" | "m" | "s";

function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, "0");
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
  const minutes = showHours
    ? Math.floor((safeSeconds % 3600) / 60)
    : Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  const [editingField, setEditingField] = React.useState<DurationField | null>(
    null,
  );
  const [draft, setDraft] = React.useState("");

  const commitParts = (h: number, m: number, s: number) => {
    const cleanH = showHours
      ? Math.max(0, Math.min(11, Number.isFinite(h) ? Math.floor(h) : 0))
      : 0;
    const cleanM = showHours
      ? Math.max(0, Math.min(59, Number.isFinite(m) ? Math.floor(m) : 0))
      : Math.max(0, Math.min(480, Number.isFinite(m) ? Math.floor(m) : 0));
    const cleanS = Math.max(
      0,
      Math.min(59, Number.isFinite(s) ? Math.floor(s) : 0),
    );
    onChange(cleanH * 3600 + cleanM * 60 + cleanS);
  };

  const stepField = (field: DurationField, delta: number) => {
    if (field === "h") {
      const nextH = Math.max(0, Math.min(11, hours + delta));
      commitParts(nextH, minutes, seconds);
      if (editingField === "h") setDraft(String(nextH));
      return;
    }
    if (field === "m") {
      const maxM = showHours ? 59 : 480;
      const nextM = Math.max(0, Math.min(maxM, minutes + delta));
      commitParts(hours, nextM, seconds);
      if (editingField === "m") setDraft(String(nextM));
      return;
    }
    const nextS = Math.max(0, Math.min(59, seconds + delta));
    commitParts(hours, minutes, nextS);
    if (editingField === "s") setDraft(String(nextS));
  };

  const renderSegment = (params: {
    field: DurationField;
    id: string;
    label: string;
    value: number;
    max: number;
    maxDigits: number;
  }) => {
    const isEditing = editingField === params.field;
    const displayValue = isEditing ? draft : padTwo(params.value);

    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl border border-border bg-surface px-2 py-2.5 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 hover:border-border-strong/35">
        <input
          id={params.id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={params.label}
          value={displayValue}
          onFocus={(e) => {
            setEditingField(params.field);
            setDraft(String(params.value));
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const digits = e.target.value
              .replace(/\D/g, "")
              .slice(0, params.maxDigits);
            setDraft(digits);
            if (digits.length > 0) {
              const num = Math.min(params.max, Number(digits));
              if (params.field === "h") commitParts(num, minutes, seconds);
              else if (params.field === "m") commitParts(hours, num, seconds);
              else commitParts(hours, minutes, num);
            }
          }}
          onBlur={() => {
            if (isEditing && draft === "") {
              if (params.field === "h") commitParts(0, minutes, seconds);
              else if (params.field === "m") commitParts(hours, 0, seconds);
              else commitParts(hours, minutes, 0);
            }
            setEditingField(null);
            setDraft("");
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              stepField(params.field, 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              stepField(params.field, -1);
            }
          }}
          className="w-full bg-transparent text-center font-mono text-2xl font-extrabold tracking-tight text-foreground tabular-nums focus:outline-none sm:text-[28px]"
        />
        <label
          htmlFor={params.id}
          className="mt-0.5 cursor-pointer font-sans text-[10px] font-bold tracking-[0.14em] text-muted uppercase select-none"
        >
          {params.label}
        </label>
      </div>
    );
  };

  return (
    <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-surface-2 p-2 sm:gap-2 sm:p-2.5">
      {showHours ? (
        <>
          {renderSegment({
            field: "h",
            id: `${idPrefix}-h`,
            label: labels.hours,
            value: hours,
            max: 11,
            maxDigits: 2,
          })}
          <span
            aria-hidden="true"
            className="font-mono text-xl font-bold text-muted/70 select-none"
          >
            :
          </span>
        </>
      ) : null}

      {renderSegment({
        field: "m",
        id: `${idPrefix}-m`,
        label: labels.minutes,
        value: minutes,
        max: showHours ? 59 : 480,
        maxDigits: showHours ? 2 : 3,
      })}

      <span
        aria-hidden="true"
        className="font-mono text-xl font-bold text-muted/70 select-none"
      >
        :
      </span>

      {renderSegment({
        field: "s",
        id: `${idPrefix}-s`,
        label: labels.seconds,
        value: seconds,
        max: 59,
        maxDigits: 2,
      })}
    </div>
  );
}
