import * as React from "react";

interface StickerChipProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "easy"
    | "steady"
    | "tempo"
    | "hard"
    | "strength"
    | "mobility"
    | "rest"
    | "volt"
    | "default";
}

export function StickerChip({
  variant = "default",
  className = "",
  children,
  ...props
}: StickerChipProps) {
  let colorStyles = "border-border bg-surface-2 text-foreground";

  if (variant === "easy") colorStyles = "border-ink/15 bg-zone-easy text-ink";
  if (variant === "steady")
    colorStyles = "border-ink/15 bg-zone-steady text-ink";
  if (variant === "tempo") colorStyles = "border-ink/15 bg-zone-tempo text-ink";
  if (variant === "hard") colorStyles = "border-ink/15 bg-zone-hard text-ink";
  if (variant === "strength")
    colorStyles = "border-ink/15 bg-zone-strength text-zone-strength-fg";
  if (variant === "mobility")
    colorStyles = "border-ink/15 bg-zone-mobility text-ink";
  if (variant === "rest") colorStyles = "border-ink/15 bg-zone-rest text-ink";
  if (variant === "volt") colorStyles = "border-ink/20 bg-volt text-ink";

  return (
    <div
      className={`inline-flex items-center justify-center rounded-md border px-2.5 py-1 font-mono text-xs font-bold tracking-wider uppercase ${colorStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
