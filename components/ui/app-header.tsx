"use client";

import * as React from "react";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export function AppHeader({ title, subtitle, rightSlot }: AppHeaderProps) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 md:hidden">
            <span className="font-mono text-[11px] font-bold tracking-widest text-muted uppercase">
              cadenza
            </span>
            <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
              <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
              <span className="h-3 w-[3px] rounded-full bg-volt ring-1 ring-ink/15" />
              <span className="h-2 w-[3px] rounded-full bg-secondary" />
            </span>
          </div>

          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl md:mt-0">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 font-sans text-xs leading-relaxed text-muted sm:text-sm">
              {subtitle}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot}
          <div className="md:hidden">
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
