import * as React from "react";

export interface MetricRowItem {
  id?: string;
  label: React.ReactNode;
  value: React.ReactNode;
  secondaryValue?: React.ReactNode;
}

export interface MetricRowListProps extends React.HTMLAttributes<HTMLDListElement> {
  rows: MetricRowItem[];
  size?: "sm" | "md";
}

/**
 * Hairline key-value metric list (`<dl>`) replacing boxed mini-cards in sidebars,
 * heart-rate zone tables, and weekly plan summaries.
 */
export function MetricRowList({
  rows,
  size = "sm",
  className = "",
  ...props
}: MetricRowListProps) {
  const rowPad = size === "md" ? "py-3" : "py-2.5";

  return (
    <dl className={`divide-y divide-border ${className}`.trim()} {...props}>
      {rows.map((row, idx) => (
        <div
          key={row.id ?? idx}
          className={`flex items-baseline justify-between gap-3 ${rowPad}`}
        >
          <dt className="min-w-0 text-sm text-muted">{row.label}</dt>
          <dd className="shrink-0 text-right tabular-nums">
            <span className="font-semibold text-foreground">{row.value}</span>
            {row.secondaryValue ? (
              <span className="ml-2 text-xs text-muted">
                {row.secondaryValue}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
