"use client";

import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import { usePwa } from "@/components/pwa/pwa-provider";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";

export function InstallPromptCard({ compact = false }: { compact?: boolean }) {
  const {
    resolvedShell,
    isStandalone,
    isIosSafari,
    canNativeInstall,
    promptInstall,
  } = usePwa();
  const copy = PWA_UI_COPY.install;

  // In standalone / Web App shell mode, hide install banner unless explicitly in compact profile view
  if (!compact && resolvedShell === "webapp") {
    return null;
  }

  return (
    <BentoCard variant="inset" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-volt text-ink ring-1 ring-ink/15">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <StickerChip variant="volt">{copy.badge}</StickerChip>
          </div>
        </div>

        {isStandalone ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-zone-easy px-2.5 py-1 font-mono text-[11px] font-bold text-ink">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Terpasang
          </span>
        ) : null}
      </div>

      <div>
        <h2 className="font-display text-base font-bold text-foreground">
          {copy.title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {isStandalone ? copy.installedNote : copy.subtitle}
        </p>
      </div>

      {!isStandalone ? (
        canNativeInstall ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => void promptInstall()}
            className="w-full gap-2 sm:w-auto"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{copy.installBtn}</span>
          </Button>
        ) : isIosSafari ? (
          <div className="space-y-2 rounded-xl border border-border bg-surface p-3 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-foreground">
              <Share
                className="h-3.5 w-3.5 text-secondary"
                aria-hidden="true"
              />
              <span>{copy.iosTitle}</span>
            </div>
            <ol className="list-inside list-decimal space-y-1 text-muted">
              {copy.iosSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="space-y-2 text-xs text-muted">
            <p className="leading-relaxed">{copy.desktopFallbackNote}</p>
            <details className="rounded-xl border border-border bg-surface p-3">
              <summary className="cursor-pointer font-semibold text-foreground">
                {copy.iosTitle}
              </summary>
              <ol className="mt-2 list-inside list-decimal space-y-1 text-muted">
                {copy.iosSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </details>
          </div>
        )
      ) : null}
    </BentoCard>
  );
}
