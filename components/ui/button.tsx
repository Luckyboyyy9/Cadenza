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
      "inline-flex items-center justify-center rounded-full font-sans font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary disabled:opacity-50 disabled:pointer-events-none";

    // Min touch target 44px achieved by default size (h-12 = 48px)
    let sizeStyles = "h-12 px-6 py-2 text-md";
    if (size === "sm") sizeStyles = "h-11 px-4 text-sm"; // 44px min
    if (size === "lg") sizeStyles = "h-14 px-8 text-lg";

    let variantStyles = "";
    if (variant === "primary") {
      variantStyles =
        "bg-primary text-ink hover:bg-primary/90 shadow-sm border border-ink/10";
    } else if (variant === "secondary") {
      variantStyles = "bg-secondary text-white hover:bg-secondary/90 shadow-sm";
    } else if (variant === "danger") {
      variantStyles = "bg-danger text-white hover:bg-danger/90 shadow-sm";
    } else if (variant === "ghost") {
      variantStyles = "hover:bg-muted/10 text-foreground";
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
