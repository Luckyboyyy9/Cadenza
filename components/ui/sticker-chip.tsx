import * as React from "react";

export type StickerChipVariant =
  | "easy"
  | "steady"
  | "tempo"
  | "hard"
  | "strength"
  | "mobility"
  | "rest"
  | "volt"
  | "success"
  | "warning"
  | "danger"
  | "outline"
  | "default";

interface StickerChipProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: StickerChipVariant;
  size?: "default" | "sm";
}

export function StickerChip({
  variant = "default",
  size = "default",
  className = "",
  children,
  ...props
}: StickerChipProps) {
  let colorStyles = "border-border bg-surface-2 text-foreground";

  if (variant === "easy" || variant === "success")
    colorStyles = "border-ink/15 bg-zone-easy text-ink";
  if (variant === "steady" || variant === "warning")
    colorStyles = "border-ink/15 bg-zone-steady text-ink";
  if (variant === "tempo") colorStyles = "border-ink/15 bg-zone-tempo text-ink";
  if (variant === "hard") colorStyles = "border-ink/15 bg-zone-hard text-ink";
  if (variant === "strength")
    colorStyles = "border-ink/15 bg-zone-strength text-zone-strength-fg";
  if (variant === "mobility")
    colorStyles = "border-ink/15 bg-zone-mobility text-ink";
  if (variant === "rest") colorStyles = "border-ink/15 bg-zone-rest text-ink";
  if (variant === "volt") colorStyles = "border-ink/20 bg-volt text-ink";
  if (variant === "danger")
    colorStyles = "border-danger/30 bg-danger text-on-danger";
  if (variant === "outline")
    colorStyles = "border-border bg-surface-2 text-foreground";

  const sizeStyles =
    size === "sm"
      ? "min-h-[24px] px-2.5 py-0.5 text-[10px]"
      : "min-h-[28px] px-3 py-0.5 text-[11px]";

  // R-11: Capsule (rounded-full) reserved consistently for status badges & chips
  return (
    <div
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border font-sans font-bold tracking-wide uppercase ${sizeStyles} ${colorStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
