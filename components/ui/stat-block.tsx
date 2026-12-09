import * as React from "react";

export function StatBlock({
  label,
  value,
  unit,
  className = "",
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <span className="font-mono text-xs font-semibold tracking-wider text-muted uppercase">
        {label}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-3xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        {unit ? (
          <span className="font-mono text-xs font-medium text-muted">
            {unit}
          </span>
        ) : null}
      </div>
    </div>
  );
}
