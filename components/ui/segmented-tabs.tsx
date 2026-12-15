"use client";

import * as React from "react";
import { LayoutGroup, m, useReducedMotion } from "framer-motion";
import {
  NAV_INDICATOR_SPRING,
  REDUCED_MOTION_TRANSITION,
} from "@/lib/ui/nav-motion";

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  options: ReadonlyArray<SegmentedTabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  layoutGroupId: string;
  className?: string;
}

/**
 * Reusable 44px-tall segmented control matching ToolbarButton height (R-11)
 * with KORA-style spring pill indicator animation.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  layoutGroupId,
  className = "",
}: SegmentedTabsProps<T>) {
  const shouldReduceMotion = useReducedMotion();
  const transition = shouldReduceMotion
    ? REDUCED_MOTION_TRANSITION
    : NAV_INDICATOR_SPRING;

  return (
    <LayoutGroup id={layoutGroupId}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface-2 p-0.5 ${className}`}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.value)}
              className={`relative flex min-h-[44px] cursor-pointer items-center justify-center rounded-[10px] px-3 font-sans text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                active
                  ? "font-bold text-accent"
                  : "font-semibold text-muted hover:text-foreground"
              }`}
            >
              {active ? (
                <m.span
                  layoutId={`${layoutGroupId}-pill`}
                  aria-hidden="true"
                  transition={transition}
                  className="absolute inset-0 rounded-lg bg-surface shadow-xs ring-1 ring-accent/40"
                />
              ) : null}
              <span className="relative z-10">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
