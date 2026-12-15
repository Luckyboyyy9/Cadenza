import * as React from "react";

export interface CalloutNoteProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title"
> {
  tone?: "accent" | "neutral" | "warning" | "danger";
  title?: React.ReactNode;
}

const TONE_BORDER: Record<NonNullable<CalloutNoteProps["tone"]>, string> = {
  accent: "border-accent/55",
  neutral: "border-border-strong/45",
  warning: "border-warning/75",
  danger: "border-danger/75",
};

/**
 * Lightweight left-bordered editorial note replacing boxed callouts inside
 * open sections and hero panels.
 */
export function CalloutNote({
  tone = "accent",
  title,
  className = "",
  children,
  ...props
}: CalloutNoteProps) {
  return (
    <div
      className={`border-l-2 py-0.5 pl-3 text-xs leading-relaxed text-muted ${TONE_BORDER[tone]} ${className}`.trim()}
      {...props}
    >
      {title ? (
        <p className="mb-0.5 font-semibold text-foreground">{title}</p>
      ) : null}
      {children}
    </div>
  );
}
