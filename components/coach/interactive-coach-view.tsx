"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Loader2,
  MessageSquareText,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { CoachChatTurn } from "@/lib/coach/interactive-coach";
import type { CoachChatOverview } from "@/services/coach-chat.service";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { ChoicePill } from "@/components/ui/choice-pill";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";

interface InteractiveCoachViewProps {
  initialOverview: CoachChatOverview;
}

const STARTER_PROMPTS = [
  "Bagaimana kesiapan lomba saya saat ini?",
  "Mengapa Average Heart Rate lebih tinggi saat Easy Run?",
  "Apa fokus sesi latihan berikutnya?",
  "Bagaimana perkembangan volume lari 4 minggu terakhir?",
] as const;

function getSourceBadge(turn: CoachChatTurn): {
  label: string;
  variant: "volt" | "easy" | "steady" | "hard" | "outline";
} {
  if (turn.source === "safety_guard" || turn.groundingKind === "safety_guard") {
    return { label: "Pengaman Keselamatan", variant: "hard" };
  }
  if (turn.source === "llm") {
    return { label: "Jawaban AI", variant: "volt" };
  }
  if (turn.groundingKind === "insufficient_data") {
    return { label: "Data Terbatas", variant: "steady" };
  }
  return { label: "Panduan Terstruktur", variant: "easy" };
}

export function InteractiveCoachView({
  initialOverview,
}: InteractiveCoachViewProps) {
  const [turns, setTurns] = React.useState<CoachChatTurn[]>(
    initialOverview.turns,
  );
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [clearSheetOpen, setClearSheetOpen] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const listEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length]);

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (sending || trimmed.length < 2) return;
    setSending(true);
    try {
      const res = await fetch("/api/coach/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          sessionId: initialOverview.focusedSession?.id ?? null,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        userTurn?: CoachChatTurn;
        assistantTurn?: CoachChatTurn;
        error?: string;
      };
      if (!res.ok || !json.userTurn || !json.assistantTurn) {
        toast.error(json.error ?? "Gagal mengirim pertanyaan ke Coach.");
        return;
      }
      setTurns((prev) => [...prev, json.userTurn!, json.assistantTurn!]);
      setDraft("");
    } catch {
      toast.error("Koneksi terputus saat menghubungi Coach.");
    } finally {
      setSending(false);
    }
  };

  const handleClearHistory = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      const res = await fetch("/api/coach/chat", { method: "DELETE" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menghapus riwayat percakapan.");
        return;
      }
      setTurns([]);
      setClearSheetOpen(false);
      toast.success(
        "Seluruh riwayat percakapan Coach dihapus. Catatan lari dan rencana tetap aman.",
      );
    } catch {
      toast.error("Koneksi gagal saat menghapus riwayat.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <Toaster />

      {/* Hero Context & Safety Summary */}
      <HeroSpotlight variant="accent" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <StickerChip variant="volt" size="sm" className="gap-1">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Coach Kontekstual</span>
            </StickerChip>
            <StickerChip variant="outline" size="sm" className="gap-1">
              <CalendarClock className="h-3 w-3" aria-hidden="true" />
              <span>Retensi maks {initialOverview.retentionDays} hari</span>
            </StickerChip>
          </div>

          {turns.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setClearSheetOpen(true)}
              className="min-h-[44px] gap-1.5 border border-border text-muted hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus Seluruh Riwayat</span>
            </Button>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            Diskusikan rencana, pace, dan kesiapan lari Anda
          </h2>
          <p className="font-sans text-xs leading-relaxed text-muted sm:text-sm">
            Periode analisis aktif:{" "}
            <strong className="font-semibold text-foreground">
              {initialOverview.dataPeriod}
            </strong>
            . Jawaban memisahkan fakta data terukur, panduan umum, dan batas
            keselamatan non-medis.
          </p>
        </div>

        {initialOverview.focusedSession ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-surface-2/80 px-3.5 py-2.5 text-xs">
            <span>
              Konteks sesi terlampir:{" "}
              <strong className="text-foreground">
                {initialOverview.focusedSession.title}
              </strong>{" "}
              ({initialOverview.focusedSession.date})
            </span>
            <Link
              href={`/plan/${initialOverview.focusedSession.id}`}
              className="font-semibold text-accent hover:underline"
            >
              Lihat Detail Sesi
            </Link>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
          <CalloutNote
            tone="neutral"
            className="flex items-start gap-2 text-xs"
          >
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <span>
              <strong>Compliance Firewall Strava aktif:</strong> data lari dari
              Strava ({initialOverview.excludedStravaCount} entri) otomatis
              dikeluarkan dan tidak pernah dikirim ke penyedia AI.
            </span>
          </CalloutNote>

          <CalloutNote
            tone="neutral"
            className="flex items-start gap-2 text-xs"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
              aria-hidden="true"
            />
            <span>
              <strong>
                Bukan diagnosis medis &amp; tanpa ubah jadwal paksa:
              </strong>{" "}
              Coach hanya memberi panduan; perubahan jadwal tetap lewat aturan
              keselamatan di Rencana.
            </span>
          </CalloutNote>
        </div>
      </HeroSpotlight>

      {/* Conversation Feed */}
      <section
        aria-label="Riwayat percakapan Coach"
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
            <MessageSquareText
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span>Percakapan Terenkripsi Akun</span>
          </h3>
          <span className="font-mono text-xs text-muted tabular-nums">
            {turns.length} pesan tersimpan
          </span>
        </div>

        {turns.length === 0 ? (
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold text-foreground">
              Mulai pertanyaan pertama Anda
            </p>
            <p className="text-xs leading-relaxed text-muted">
              Pilih salah satu topik di bawah atau tulis pertanyaan spesifik
              mengenai jadwal minggu ini, tren pace, detak jantung, atau
              persiapan lomba.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {STARTER_PROMPTS.map((prompt) => (
                <ChoicePill
                  key={prompt}
                  active={false}
                  size="sm"
                  disabled={sending}
                  onClick={() => void submitQuestion(prompt)}
                >
                  {prompt}
                </ChoicePill>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {turns.map((turn) => {
              const isUser = turn.role === "user";
              const badge = getSourceBadge(turn);
              return (
                <article
                  key={turn.id}
                  className={`rounded-2xl border p-4 ${
                    isUser
                      ? "ml-auto max-w-2xl border-accent/35 bg-accent/10"
                      : "max-w-3xl border-border bg-surface"
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                      {!isUser ? (
                        <Bot
                          className="h-3.5 w-3.5 text-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>{isUser ? "Anda" : "Cadenza Coach"}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isUser ? (
                        <StickerChip variant={badge.variant} size="sm">
                          {badge.label}
                        </StickerChip>
                      ) : null}
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {turn.createdAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">
                    {turn.content}
                  </p>

                  {!isUser &&
                  (turn.dataPeriod || turn.metricsUsed.length > 0) ? (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5 text-[11px] text-muted">
                      {turn.dataPeriod ? (
                        <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono">
                          Periode: {turn.dataPeriod}
                        </span>
                      ) : null}
                      {turn.metricsUsed.map((metric) => (
                        <span
                          key={metric}
                          className="rounded-md border border-border px-2 py-0.5 font-mono"
                        >
                          {metric}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
            <div ref={listEndRef} />
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(draft);
          }}
          className="space-y-3 rounded-2xl border border-border bg-surface p-4"
        >
          <Textarea
            label="Tulis pertanyaan untuk Coach"
            placeholder="Contoh: Mengapa detak jantung saya cepat naik di lari santai minggu ini?"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            rows={3}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-muted tabular-nums">
              {draft.trim().length}/500 karakter · tanpa data GPS/catatan
              pribadi
            </span>
            <Button
              type="submit"
              variant="primary"
              disabled={sending || draft.trim().length < 2}
              className="min-h-[44px] gap-2"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {sending ? "Menyusun jawaban..." : "Kirim Pertanyaan"}
              </span>
            </Button>
          </div>
        </form>
      </section>

      {/* Delete Confirmation Sheet */}
      <Sheet
        open={clearSheetOpen}
        onOpenChange={setClearSheetOpen}
        title="Hapus Seluruh Riwayat Coach?"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Hapus Seluruh Riwayat Coach?
            </h2>
            <p className="text-xs leading-relaxed text-muted">
              Seluruh pesan percakapan di Coach akan dihapus permanen dari akun
              Anda. Riwayat aktivitas lari, rencana latihan, dan hasil lomba
              tetap tersimpan.
            </p>
          </div>
          <CalloutNote
            tone="warning"
            className="flex items-start gap-2 text-xs"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
              aria-hidden="true"
            />
            <span>
              Tindakan ini menghapus permanen seluruh pesan chat yang tersimpan
              (termasuk salinan percakapan dalam masa retensi 30 hari).
            </span>
          </CalloutNote>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={clearing}
              onClick={() => setClearSheetOpen(false)}
              className="min-h-[44px]"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={clearing}
              onClick={() => void handleClearHistory()}
              className="min-h-[44px] gap-1.5"
            >
              {clearing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Hapus Permanen</span>
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
