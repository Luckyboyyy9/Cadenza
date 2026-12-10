"use client";

import * as React from "react";
import Link from "next/link";

export type ToolbarButtonVariant = "default" | "danger" | "primary";

interface BaseToolbarProps {
  variant?: ToolbarButtonVariant;
  className?: string;
  children: React.ReactNode;
}

type ToolbarButtonAsButton = BaseToolbarProps &
  Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    keyof BaseToolbarProps
  > & {
    href?: undefined;
    download?: undefined;
  };

type ToolbarButtonAsLink = BaseToolbarProps &
  Omit<
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    keyof BaseToolbarProps
  > & {
    href: string;
    download?: string;
  };

export type ToolbarButtonProps = ToolbarButtonAsButton | ToolbarButtonAsLink;

function getVariantClasses(variant: ToolbarButtonVariant): string {
  if (variant === "danger") {
    return "border border-border bg-surface-2 text-danger hover:border-danger/40 hover:bg-surface-3";
  }
  if (variant === "primary") {
    return "border border-primary/20 bg-primary text-on-primary shadow-sm hover:opacity-92";
  }
  return "border border-border bg-surface-2 text-foreground hover:bg-surface-3";
}

const BASE_CLASSES =
  "inline-flex h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 font-sans text-xs font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Reusable 44px-tall toolbar action control enforcing R-11 (12px radius) across all Cadenza toolbars.
 */
export function ToolbarButton(props: ToolbarButtonProps) {
  const { variant = "default", className = "", children, ...rest } = props;
  const classes = `${BASE_CLASSES} ${getVariantClasses(variant)} ${className}`;

  if ("href" in props && typeof props.href === "string") {
    const { href, download, ...anchorRest } = rest as Omit<
      ToolbarButtonAsLink,
      keyof BaseToolbarProps
    >;
    if (download !== undefined) {
      return (
        <a href={href} download={download} className={classes} {...anchorRest}>
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...anchorRest}>
        {children}
      </Link>
    );
  }

  const buttonRest = rest as Omit<
    ToolbarButtonAsButton,
    keyof BaseToolbarProps
  >;
  return (
    <button
      type={buttonRest.type ?? "button"}
      className={classes}
      {...buttonRest}
    >
      {children}
    </button>
  );
}
