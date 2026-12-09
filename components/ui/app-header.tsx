"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Calendar, Home, User } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

const DESKTOP_NAV_LINKS = [
  { label: "Hari Ini", href: "/today", icon: Home },
  { label: "Rencana", href: "/plan", icon: Calendar },
  { label: "Progres", href: "/progress", icon: Activity },
  { label: "Profil", href: "/profile", icon: User },
] as const;

export function AppHeader({ title, subtitle, rightSlot }: AppHeaderProps) {
  const pathname = usePathname();

  return (
    <header className="mb-6 space-y-5">
      {/* Desktop: Sticky floating frosted KORA navbar (no Web/App toggle clutter) */}
      <div className="sticky top-3 z-40 hidden items-center justify-between gap-4 rounded-2xl border border-border/80 bg-surface/88 px-4 py-2.5 shadow-[var(--shadow-card)] backdrop-blur-xl md:flex">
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

        <nav
          aria-label="Navigasi Utama Desktop"
          className="flex items-center gap-1 rounded-xl border border-border/70 bg-surface-2 p-1"
        >
          {DESKTOP_NAV_LINKS.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 font-sans text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  active
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-muted hover:bg-surface hover:text-foreground"
                }`}
              >
                <Icon
                  className="h-3.5 w-3.5"
                  strokeWidth={active ? 2.25 : 2}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
        </div>
      </div>

      {/* Page Header Row */}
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
