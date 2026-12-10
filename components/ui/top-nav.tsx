"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, m, useReducedMotion } from "framer-motion";
import { Activity, Calendar, Home, User } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  isCadenzaNavActive,
  NAV_INDICATOR_SPRING,
  REDUCED_MOTION_TRANSITION,
} from "@/lib/ui/nav-motion";

const DESKTOP_NAV_LINKS = [
  { label: "Hari Ini", href: "/today", icon: Home },
  { label: "Rencana", href: "/plan", icon: Calendar },
  { label: "Progres", href: "/progress", icon: Activity },
  { label: "Profil", href: "/profile", icon: User },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const pillTransition = shouldReduceMotion
    ? REDUCED_MOTION_TRANSITION
    : NAV_INDICATOR_SPRING;

  return (
    <div className="mx-auto hidden w-full max-w-5xl px-4 pt-3 sm:px-6 md:block">
      <div className="cadenza-top-nav-bar sticky top-3 z-40 flex items-center justify-between gap-4 rounded-2xl border border-border/80 px-4 py-2.5 shadow-[var(--shadow-card)]">
        <Link
          href="/today"
          className="flex items-center gap-2 rounded-lg px-1 py-0.5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        >
          <span className="font-display text-base font-bold tracking-tight text-foreground lowercase">
            cadenza
          </span>
          <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
            <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
            <span className="h-3.5 w-[3px] rounded-full bg-volt ring-1 ring-ink/15" />
            <span className="h-2.5 w-[3px] rounded-full bg-secondary" />
          </span>
        </Link>

        <LayoutGroup id="cadenza-desktop-nav">
          <nav
            aria-label="Navigasi Desktop"
            className="flex items-center gap-1 rounded-full border border-border/70 bg-surface-2/85 p-1"
          >
            {DESKTOP_NAV_LINKS.map((item) => {
              const active = isCadenzaNavActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`cadenza-top-nav-link focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                    active ? "is-active" : ""
                  }`}
                >
                  {active ? (
                    <m.span
                      layoutId="desktop-nav-active-pill"
                      aria-hidden="true"
                      transition={pillTransition}
                      className="cadenza-top-nav-pill"
                    />
                  ) : null}
                  <Icon
                    className="relative z-10 h-3.5 w-3.5"
                    strokeWidth={active ? 2.25 : 2}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="flex items-center gap-2">
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
