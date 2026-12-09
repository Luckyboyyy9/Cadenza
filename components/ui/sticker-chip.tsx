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
    | "default";
}

export function StickerChip({
  variant = "default",
  className = "",
  children,
  ...props
}: StickerChipProps) {
  // Zone labels: background is base zone color, text is ink (except strength = white).
  // Default variant uses surface with primary border.
  let colorStyles = "bg-surface text-ink border border-primary";

  if (variant === "easy") colorStyles = "bg-zone-easy text-ink border-ink/20";
  if (variant === "steady")
    colorStyles = "bg-zone-steady text-ink border-ink/20";
  if (variant === "tempo") colorStyles = "bg-zone-tempo text-ink border-ink/20";
  if (variant === "hard") colorStyles = "bg-zone-hard text-ink border-ink/20";
  if (variant === "strength")
    colorStyles = "bg-zone-strength text-white border-white/20";
  if (variant === "mobility")
    colorStyles = "bg-zone-mobility text-ink border-ink/20";
  if (variant === "rest") colorStyles = "bg-zone-rest text-ink border-ink/20";

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full border px-4 py-1.5 font-mono text-sm font-semibold tracking-wider uppercase shadow-sm ${colorStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
