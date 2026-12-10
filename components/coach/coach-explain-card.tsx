"use client";

import * as React from "react";
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { CoachExplanation } from "@/lib/coach/explain-schema";
import { COACH_UI_COPY } from "@/lib/i18n/coach-exercises";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

interface CoachExplainCardProps {
  sessionId: string;
  initialPurpose: string | null;
  initialCoachNote: string | null;
  initialTips: string[];
}

export function CoachExplainCard({
  sessionId,
  initialPurpose,
  initialCoachNote,
  initialTips,
}: CoachExplainCardProps) {
  const copy = COACH_UI_COPY.coachCard;

  const hasInitialRich =
    Boolean(initialPurpose) &&
    Boolean(initialCoachNote) &&
    initialTips.length >= 2;

  const [explanation, setExplanation] = React.useState<CoachExplanation | null>(
    hasInitialRich && initialPurpose && initialCoachNote
      ? {
          purpose: initialPurpose,
          coachNote: initialCoachNote,
          tips: initialTips,
        }
      : null,
  );
  const [source, setSource] = React.useState<"llm" | "template">("template");
  const [isLoading, setIsLoading] = React.useState(false);

  async function handleExplain(forceRefresh: boolean) {
    setIsLoading(true);
    try {
      const response = await fetch("/api/coach/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, forceRefresh }),
      });
      const json = (await response.json()) as {
        ok?: boolean;
        source?: "llm" | "template";
        explanation?: CoachExplanation;
        error?: string;
      };
      if (!response.ok || !json.explanation) {
        toast.error(json.error ?? "Gagal menyusun penjelasan coach.");
        return;
      }
      setExplanation(json.explanation);
      setSource(json.source ?? "template");
      toast.success("Penjelasan coach siap.");
    } catch {
      toast.error("Koneksi gagal saat meminta penjelasan coach.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <BentoCard className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-secondary" aria-hidden="true" />
          <h3 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            {copy.title}
          </h3>
        </div>
        <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
          {source === "llm" ? copy.sourceLlmBadge : copy.sourceTemplateBadge}
        </span>
      </div>

      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Menyusun penjelasan coach"
          className="space-y-3"
        >
          <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>
          <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/4" />
          </div>
        </div>
      ) : explanation ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-surface-2 p-3">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              {copy.whyLabel}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {explanation.purpose}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface-2 p-3">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              {copy.noteLabel}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {explanation.coachNote}
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              {copy.tipsLabel}
            </p>
            <ul className="space-y-1.5">
              {explanation.tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs leading-relaxed text-foreground"
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                    aria-hidden="true"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant={explanation ? "secondary" : "primary"}
          size="sm"
          disabled={isLoading}
          onClick={() => handleExplain(Boolean(explanation))}
          className="gap-1.5"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : explanation ? (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {isLoading
              ? copy.loadingBtn
              : explanation
                ? copy.refreshBtn
                : copy.explainBtn}
          </span>
        </Button>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
            aria-hidden="true"
          />
          <span>{copy.firewallNote}</span>
        </span>
      </div>
    </BentoCard>
  );
}
