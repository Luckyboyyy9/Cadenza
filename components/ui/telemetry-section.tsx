import * as React from "react";

export interface TelemetrySectionProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  "title"
> {
  as?: "section" | "div";
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  topBorder?: boolean;
  headerClassName?: string;
}

/**
 * Open hairline-divided section wrapper replacing stacked card-in-card boxes
 * across Cadenza telemetry, planning, and integration screens.
 */
export function TelemetrySection({
  as = "section",
  title,
  subtitle,
  icon,
  action,
  topBorder = true,
  headerClassName = "",
  className = "",
  children,
  ...props
}: TelemetrySectionProps) {
  const Component = as;
  const dividerClass = topBorder ? "border-t border-border pt-6" : "";

  return (
    <Component className={`${dividerClass} ${className}`.trim()} {...props}>
      {title || subtitle || action ? (
        <div
          className={`flex flex-wrap items-start justify-between gap-3 ${headerClassName}`.trim()}
        >
          <div className="min-w-0 space-y-0.5">
            {title ? (
              <div className="flex items-center gap-2">
                {icon ? (
                  <span className="shrink-0 text-accent" aria-hidden="true">
                    {icon}
                  </span>
                ) : null}
                <h2 className="font-display text-base font-bold tracking-tight text-foreground">
                  {title}
                </h2>
              </div>
            ) : null}
            {subtitle ? (
              <p className="text-xs leading-relaxed text-muted">{subtitle}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </Component>
  );
}
