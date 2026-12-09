import * as React from "react";

export function BentoCard({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`overflow-hidden rounded-3xl border border-muted/20 bg-surface p-6 shadow-sm ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
