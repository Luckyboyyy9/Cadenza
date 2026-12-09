"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePwa } from "@/components/pwa/pwa-provider";
import { ShellModeToggle } from "@/components/pwa/shell-mode-toggle";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

const WEB_NAV_LINKS = [
  { label: "Hari Ini", href: "/today" },
  { label: "Rencana", href: "/plan" },
  { label: "Progres", href: "/progress" },
  { label: "Profil", href: "/profile" },
] as const;

export function AppHeader({ title, subtitle, rightSlot }: AppHeaderProps) {
  const pathname = usePathname();
  const { resolvedShell } = usePwa();

  return (
    <header className="mb-5 space-y-3">
      {resolvedShell === "web" ? (
        <div className="hidden items-center justify-between gap-4 border-b border-border pb-3 md:flex">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-tight text-foreground">
              cadenza
            </span>
            <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
              <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
              <span className="h-3 w-[3px] rounded-full bg-volt ring-1 ring-ink/15" />
              <span className="h-2 w-[3px] rounded-full bg-secondary" />
            </span>
            <span className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted uppercase">
              Web
            </span>
          </div>

          <nav aria-label="Navigasi Web" className="flex items-center gap-1">
            {WEB_NAV_LINKS.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[40px] items-center rounded-xl px-3 font-sans text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                    active
                      ? "bg-primary text-on-primary shadow-xs"
                      : "text-muted hover:bg-surface-2 hover:text-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ShellModeToggle compact />
            <ThemeToggle />
          </div>
        </div>
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div
            className={`flex items-center gap-2 ${
              resolvedShell === "web" ? "md:hidden" : ""
            }`}
          >
            <span className="font-mono text-[11px] font-bold tracking-widest text-muted uppercase">
              cadenza
            </span>
            <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
              <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
              <span className="h-3 w-[3px] rounded-full bg-volt ring-1 ring-ink/15" />
              <span className="h-2 w-[3px] rounded-full bg-secondary" />
            </span>
            {resolvedShell === "webapp" ? (
              <span className="rounded-md bg-volt px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink uppercase">
                App
              </span>
            ) : null}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-xs text-muted sm:text-sm">{subtitle}</p>
          ) : null}
        </div>

        <div
          className={`flex shrink-0 items-center gap-2 ${
            resolvedShell === "web" ? "md:hidden" : ""
          }`}
        >
          {rightSlot}
          <ShellModeToggle compact />
          <ThemeToggle />
        </div>
        {rightSlot && resolvedShell === "web" ? (
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            {rightSlot}
          </div>
        ) : null}
      </div>
    </header>
  );
}
