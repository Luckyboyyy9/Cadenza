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
      <span className="font-mono text-sm font-semibold tracking-wider text-muted uppercase">
        {label}
      </span>
      <div className="flex items-baseline gap-1">
        <span className="font-display text-4xl font-bold tracking-tight text-foreground">
          {value}
        </span>
        {unit && (
          <span className="font-sans font-medium text-muted">{unit}</span>
        )}
      </div>
    </div>
  );
}
