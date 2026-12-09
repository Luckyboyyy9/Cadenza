import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "default" | "sm" | "lg";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className = "", variant = "primary", size = "default", ...props },
    ref,
  ) => {
    const baseStyles =
      "inline-flex cursor-pointer items-center justify-center rounded-xl font-sans font-semibold transition-[transform,opacity,box-shadow] duration-150 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50";

    // Min touch target >= 44px across all sizes
    let sizeStyles = "min-h-[48px] px-5 py-2.5 text-sm";
    if (size === "sm") sizeStyles = "min-h-[44px] px-4 py-2 text-xs";
    if (size === "lg") sizeStyles = "min-h-[52px] px-6 py-3 text-base";

    let variantStyles = "";
    if (variant === "primary") {
      variantStyles = "bg-primary text-on-primary hover:opacity-92 shadow-sm";
    } else if (variant === "secondary") {
      variantStyles =
        "border border-border-strong/25 bg-surface-2 text-foreground hover:bg-surface-3";
    } else if (variant === "danger") {
      variantStyles = "bg-danger text-on-danger hover:opacity-92 shadow-sm";
    } else if (variant === "ghost") {
      variantStyles = "bg-transparent text-foreground hover:bg-surface-2";
    }

    return (
      <button
        ref={ref}
        className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button };
