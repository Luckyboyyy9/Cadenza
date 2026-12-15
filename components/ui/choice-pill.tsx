import * as React from "react";

export interface ChoicePillProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "type"
> {
  active: boolean;
  tone?: "primary" | "accent" | "subtle";
  size?: "sm" | "md";
  type?: "button" | "submit" | "reset";
}

const SIZE_CLASS: Record<NonNullable<ChoicePillProps["size"]>, string> = {
  sm: "min-h-[44px] px-3.5 py-2 text-xs",
  md: "min-h-[44px] px-4 py-2 text-sm",
};

/**
 * Standardized accessible toggle pill button (>= 44px touch target) for filters,
 * distance selectors, and mutually exclusive option bars across Cadenza.
 */
export const ChoicePill = React.forwardRef<HTMLButtonElement, ChoicePillProps>(
  (
    {
      active,
      tone = "primary",
      size = "sm",
      type = "button",
      className = "",
      children,
      ...props
    },
    ref,
  ) => {
    let toneClass = "";
    if (tone === "primary") {
      toneClass = active
        ? "bg-primary text-on-primary shadow-sm"
        : "border border-border bg-surface-2 text-muted hover:bg-surface-3 hover:text-foreground";
    } else if (tone === "accent") {
      toneClass = active
        ? "border border-accent bg-accent/15 text-foreground shadow-sm"
        : "border border-border bg-surface-2 text-muted hover:bg-surface-3 hover:text-foreground";
    } else {
      toneClass = active
        ? "border border-border-strong/40 bg-surface text-foreground shadow-sm"
        : "border border-border bg-surface-2 text-muted hover:text-foreground";
    }

    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={active}
        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASS[size]} ${toneClass} ${className}`.trim()}
        {...props}
      >
        {children}
      </button>
    );
  },
);
ChoicePill.displayName = "ChoicePill";
