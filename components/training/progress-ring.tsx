import * as React from "react";

interface ProgressRingProps {
  valuePct: number;
  size?: number;
  strokeWidth?: number;
  label: string;
  centerTop: string;
  centerBottom?: string;
}

export function ProgressRing({
  valuePct,
  size = 96,
  strokeWidth = 9,
  label,
  centerTop,
  centerBottom,
}: ProgressRingProps) {
  const id = React.useId();
  const clamped = Math.min(100, Math.max(0, valuePct));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--aqua-strong)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-base leading-none font-bold text-foreground tabular-nums">
          {centerTop}
        </span>
        {centerBottom ? (
          <span className="mt-1 font-mono text-[10px] leading-none font-semibold text-muted">
            {centerBottom}
          </span>
        ) : null}
      </div>
    </div>
  );
}
