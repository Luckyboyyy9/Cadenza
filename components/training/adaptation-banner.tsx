"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { COACH_UI_COPY } from "@/lib/i18n/coach-exercises";
import { formatKmId } from "@/lib/i18n/training-ui";
import type { PendingAdaptationItem } from "@/services/adaptation.service";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

interface AdaptationBannerProps {
  adaptation: PendingAdaptationItem;
}

export function AdaptationBanner({ adaptation }: AdaptationBannerProps) {
  const router = useRouter();
  const copy = COACH_UI_COPY.adaptationBanner;

  const [dismissed, setDismissed] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState<"undo" | "accept" | null>(
    null,
  );

  if (dismissed) {
    return null;
  }

  async function handleAction(action: "undo" | "accept") {
    setBusyAction(action);
    try {
      const endpoint =
        action === "undo"
          ? `/api/adaptations/${adaptation.id}/undo`
          : `/api/adaptations/${adaptation.id}/accept`;

      const response = await fetch(endpoint, { method: "POST" });
      const json = (await response.json()) as { error?: string };

      if (!response.ok) {
        toast.error(json.error ?? "Gagal memproses perubahan adaptasi.");
        return;
      }

      toast.success(action === "undo" ? copy.undoneToast : copy.acceptedToast);
      setDismissed(true);
      router.refresh();
    } catch {
      toast.error("Koneksi gagal saat memperbarui adaptasi rencana.");
    } finally {
      setBusyAction(null);
    }
  }

  const showKmDelta =
    adaptation.beforeTargetKm !== null &&
    adaptation.afterTargetKm !== null &&
    Math.abs(adaptation.beforeTargetKm - adaptation.afterTargetKm) >= 0.1;

  return (
    <BentoCard
      variant="accent"
      className="space-y-3 border-secondary/40 bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-on-secondary">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="font-mono text-xs font-bold tracking-wider text-foreground uppercase">
            {copy.title}
          </span>
        </div>

        {showKmDelta &&
        adaptation.beforeTargetKm !== null &&
        adaptation.afterTargetKm !== null ? (
          <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-foreground tabular-nums">
            {formatKmId(adaptation.beforeTargetKm)} km →{" "}
            {formatKmId(adaptation.afterTargetKm)} km
          </span>
        ) : null}
      </div>

      <p className="text-sm leading-relaxed text-foreground">
        {adaptation.reason}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busyAction !== null}
          onClick={() => handleAction("undo")}
          className="gap-1.5"
        >
          {busyAction === "undo" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copy.undoBtn}</span>
        </Button>

        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={busyAction !== null}
          onClick={() => handleAction("accept")}
          className="gap-1.5"
        >
          {busyAction === "accept" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copy.acceptBtn}</span>
        </Button>
      </div>
    </BentoCard>
  );
}
