"use client";

import * as React from "react";
import { HelpCircle, Loader2, MessageSquareText } from "lucide-react";
import {
  QUICK_COACH_QUESTIONS,
  type QuickCoachQuestionKey,
  type QuickQuestionAnswer,
} from "@/lib/coach/quick-questions";
import { BentoCard } from "@/components/ui/bento-card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

interface QuickQuestionsCardProps {
  sessionId: string;
}

/**
 * FR-47: Preset coach quick-question buttons on /plan/[sessionId].
 * Zero free-text input; deterministic answers respecting validatePlan() and offline fallback.
 */
export function QuickQuestionsCard({ sessionId }: QuickQuestionsCardProps) {
  const [loadingKey, setLoadingKey] =
    React.useState<QuickCoachQuestionKey | null>(null);
  const [answer, setAnswer] = React.useState<QuickQuestionAnswer | null>(null);

  async function handleAsk(questionKey: QuickCoachQuestionKey) {
    setLoadingKey(questionKey);
    try {
      const response = await fetch("/api/coach/quick-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, questionKey }),
      });
      const json = (await response.json()) as Partial<QuickQuestionAnswer> & {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !json.answer) {
        toast.error(json.error ?? "Gagal memuat jawaban coach.");
        return;
      }
      setAnswer({
        questionKey,
        questionLabel: json.questionLabel ?? "",
        answer: json.answer,
        source: json.source ?? "template",
      });
    } catch {
      const fallbackLabel =
        QUICK_COACH_QUESTIONS.find((q) => q.key === questionKey)?.label ??
        "Pertanyaan Coach";
      setAnswer({
        questionKey,
        questionLabel: fallbackLabel,
        answer:
          "Koneksi sedang terputus. Ikuti panduan target zona detak jantung, pace, dan Skala Usaha terstruktur di halaman ini.",
        source: "template",
      });
    } finally {
      setLoadingKey(null);
    }
  }

  return (
    <BentoCard className="space-y-3">
      <div className="flex items-center gap-2">
        <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" />
        <h3 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
          Pertanyaan Cepat Coach
        </h3>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_COACH_QUESTIONS.map((q) => {
          const active = answer?.questionKey === q.key;
          const isLoading = loadingKey === q.key;
          return (
            <button
              key={q.key}
              type="button"
              disabled={loadingKey !== null}
              aria-pressed={active}
              onClick={() => handleAsk(q.key)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                active
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
              }`}
            >
              {isLoading ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span>{q.label}</span>
            </button>
          );
        })}
      </div>

      {loadingKey !== null ? (
        <div
          aria-busy="true"
          aria-label="Menyiapkan jawaban coach"
          className="space-y-2 rounded-xl border border-border bg-surface-2 p-3"
        >
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
        </div>
      ) : answer ? (
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-xs">
          <p className="inline-flex items-center gap-1.5 font-semibold text-foreground">
            <MessageSquareText
              className="h-3.5 w-3.5 shrink-0 text-secondary"
              aria-hidden="true"
            />
            <span>{answer.questionLabel}</span>
          </p>
          <p className="mt-1.5 leading-relaxed text-foreground">
            {answer.answer}
          </p>
        </div>
      ) : null}
    </BentoCard>
  );
}
