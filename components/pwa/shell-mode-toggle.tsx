"use client";

import { Globe, Smartphone } from "lucide-react";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import { usePwa } from "@/components/pwa/pwa-provider";

export function ShellModeToggle({ compact = false }: { compact?: boolean }) {
  const { resolvedShell, setShellPreference } = usePwa();
  const copy = PWA_UI_COPY.shellSwitcher;

  return (
    <div
      role="group"
      aria-label={copy.label}
      className="inline-flex gap-1 rounded-xl border border-border-strong/25 bg-surface p-1 shadow-xs"
    >
      <button
        type="button"
        aria-pressed={resolvedShell === "web"}
        onClick={() => setShellPreference("web")}
        title={copy.descriptionWeb}
        className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
          resolvedShell === "web"
            ? "bg-primary text-on-primary"
            : "text-muted hover:text-foreground"
        }`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact ? (
          <span>{copy.web}</span>
        ) : (
          <span className="hidden sm:inline">{copy.web}</span>
        )}
      </button>
      <button
        type="button"
        aria-pressed={resolvedShell === "webapp"}
        onClick={() => setShellPreference("webapp")}
        title={copy.descriptionWebApp}
        className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
          resolvedShell === "webapp"
            ? "bg-primary text-on-primary"
            : "text-muted hover:text-foreground"
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact ? (
          <span>{copy.webApp}</span>
        ) : (
          <span className="hidden sm:inline">{copy.webApp}</span>
        )}
      </button>
    </div>
  );
}
