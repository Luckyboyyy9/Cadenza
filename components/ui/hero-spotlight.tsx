import * as React from "react";

export interface HeroSpotlightProps extends React.HTMLAttributes<HTMLElement> {
  as?: "section" | "div";
  variant?: "accent" | "plain";
  padding?: "compact" | "default" | "spacious";
}

const PADDING_CLASS: Record<
  NonNullable<HeroSpotlightProps["padding"]>,
  string
> = {
  compact: "p-5 sm:p-6",
  default: "p-6 sm:p-7",
  spacious: "p-6 sm:p-8",
};

/**
 * Primary radial-spotlight container anchored at the top of Cadenza dashboards
 * and detail views so hero emphasis remains identical across pages.
 */
export function HeroSpotlight({
  as = "section",
  variant = "accent",
  padding = "default",
  className = "",
  children,
  ...props
}: HeroSpotlightProps) {
  const Component = as;
  const surfaceStyles =
    variant === "accent"
      ? "bg-surface bg-[radial-gradient(at_0_0,color-mix(in_srgb,var(--accent)_9%,transparent),transparent_62%)]"
      : "bg-surface";

  return (
    <Component
      className={`rounded-3xl border border-border ${surfaceStyles} ${PADDING_CLASS[padding]} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
