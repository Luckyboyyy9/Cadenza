import * as React from "react";

export interface BentoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "raised" | "accent" | "inset";
}

export function BentoCard({
  variant = "default",
  className = "",
  children,
  ...props
}: BentoCardProps) {
  let variantStyles =
    "border border-border bg-surface text-foreground shadow-[var(--shadow-card)] backdrop-blur-md";

  if (variant === "raised") {
    variantStyles =
      "border border-border-strong/30 bg-surface text-foreground shadow-[var(--shadow-elevated)] backdrop-blur-md";
  } else if (variant === "accent") {
    variantStyles =
      "border border-primary/35 bg-surface text-foreground shadow-[var(--shadow-card)] backdrop-blur-md";
  } else if (variant === "inset") {
    variantStyles = "border border-border bg-surface-2 text-foreground";
  }

  return (
    <div
      className={`overflow-hidden rounded-[20px] p-5 ${variantStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
