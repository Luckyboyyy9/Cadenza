"use client";

import * as React from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Mail,
  Watch,
  Wind,
} from "lucide-react";
import { createClient } from "@/lib/db/client";
import {
  friendlyAuthErrorMessage,
  magicLinkSchema,
  maskEmail,
  resolveSafeRedirect,
} from "@/lib/auth/security";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";

interface LoginFormProps {
  initialRedirect: string;
  initialError?: string;
}

const RESEND_COOLDOWN_SECONDS = 60;

const RHYTHM_BARS = [
  { day: "Sn", heightClass: "h-6", toneClass: "bg-zone-easy" },
  { day: "Sl", heightClass: "h-10", toneClass: "bg-zone-tempo" },
  { day: "Rb", heightClass: "h-2.5", toneClass: "bg-surface-3" },
  {
    day: "Km",
    heightClass: "h-12",
    toneClass: "bg-volt ring-1 ring-border-strong",
  },
  { day: "Jm", heightClass: "h-5", toneClass: "bg-zone-strength" },
  { day: "Sb", heightClass: "h-7", toneClass: "bg-zone-easy" },
  { day: "Mg", heightClass: "h-14", toneClass: "bg-secondary" },
] as const;

export function LoginForm({ initialRedirect, initialError }: LoginFormProps) {
  const [email, setEmail] = React.useState("");
  const [acceptedPrivacy, setAcceptedPrivacy] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState(initialError ?? "");
  const [sentToMasked, setSentToMasked] = React.useState("");

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || cooldown > 0) return;

    setErrorMessage("");
    setSentToMasked("");

    const parsed = magicLinkSchema.safeParse({
      email,
      acceptedPrivacy,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(
        firstIssue?.message ?? "Periksa kembali data masuk kamu.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const safeNext = resolveSafeRedirect(initialRedirect);
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", safeNext);

      const { error } = await supabase.auth.signInWithOtp({
        email: parsed.data.email,
        options: {
          emailRedirectTo: callbackUrl.toString(),
          shouldCreateUser: true,
        },
      });

      if (error) {
        setErrorMessage(friendlyAuthErrorMessage(error));
        return;
      }

      setSentToMasked(maskEmail(parsed.data.email));
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setErrorMessage(friendlyAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-8 lg:px-8">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left editorial showcase on desktop (hidden on narrow mobile to keep login focused) */}
        <section
          aria-label="Pratinjau Ritme Latihan Cadenza"
          className="hidden space-y-6 lg:col-span-6 lg:block"
        >
          <div className="flex items-center gap-2">
            <span className="font-display text-2xl font-bold tracking-tight lowercase">
              cadenza
            </span>
            <span className="flex h-4 items-end gap-0.5" aria-hidden="true">
              <span className="h-2 w-1 rounded-full bg-secondary" />
              <span className="h-4 w-1 rounded-full bg-volt" />
              <span className="h-3 w-1 rounded-full bg-secondary" />
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl leading-tight font-bold tracking-tight">
              Temukan ritme larimu.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Rencana lari adaptif berbasis target lomba, jadwal nyata, dan
              aturan keselamatan beban yang tervalidasi.
            </p>
          </div>

          <BentoCard variant="raised" className="max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold tracking-wider text-muted uppercase">
                Ritme Beban · Minggu 4
              </span>
              <StickerChip variant="volt">Build</StickerChip>
            </div>

            <div className="grid min-h-[88px] grid-cols-7 items-end gap-2 pt-2 pb-1">
              {RHYTHM_BARS.map((bar) => (
                <div
                  key={bar.day}
                  className="flex flex-col items-center justify-end gap-1.5"
                >
                  <div
                    className={`w-full rounded-md ${bar.heightClass} ${bar.toneClass}`}
                  />
                  <span className="font-mono text-[10px] font-medium text-muted">
                    {bar.day}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3">
              <div>
                <p className="font-mono text-[10px] text-muted uppercase">
                  Sesi Kunci
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  8,0 km
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-muted uppercase">
                  Pace
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  5:05–5:15
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-muted uppercase">
                  Skala Usaha
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                  7 / 10
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted">
              <Wind
                className="h-4 w-4 shrink-0 text-zone-tempo-strong"
                aria-hidden="true"
              />
              <span>
                Adaptif cuaca tropis Indonesia &amp; batas lonjakan sesi aman.
              </span>
            </div>
          </BentoCard>
        </section>

        {/* Right authentication card (full focus on mobile 360px) */}
        <section className="mx-auto w-full max-w-md lg:col-span-6">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-bold tracking-tight lowercase">
                cadenza
              </span>
              <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
                <span className="h-3.5 w-[3px] rounded-full bg-volt" />
                <span className="h-2.5 w-[3px] rounded-full bg-secondary" />
              </span>
            </div>
            <span className="rounded-lg bg-surface-2 px-2.5 py-1 font-mono text-xs text-muted">
              ID · km
            </span>
          </div>

          <BentoCard variant="raised" className="space-y-6 p-6">
            <header className="space-y-1.5">
              <h2 className="font-display text-2xl leading-tight font-bold">
                Masuk ke Cadenza
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                Masukkan email kamu. Kami kirim tautan masuk sekali pakai tanpa
                kata sandi.
              </p>
            </header>

            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 p-3.5 text-sm text-danger"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {sentToMasked ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-success/40 bg-success/10 p-3.5 text-sm text-foreground"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-success-strong"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">Tautan masuk dikirim</p>
                  <p className="text-muted">
                    Jika alamat{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {sentToMasked}
                    </span>{" "}
                    valid, buka email kamu dan ketuk tautan masuknya.
                  </p>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label
                  htmlFor="login-email"
                  className="block font-sans text-sm font-semibold text-foreground"
                >
                  Alamat Email
                </label>
                <div className="relative flex items-center">
                  <Mail
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="pelari@contoh.id"
                    className="min-h-[48px] w-full rounded-xl border border-border bg-surface-2 pr-4 pl-10 font-sans text-base text-foreground placeholder:text-muted/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                  />
                </div>
              </div>

              <label
                htmlFor="login-privacy"
                className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted"
              >
                <input
                  id="login-privacy"
                  name="acceptedPrivacy"
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                />
                <span>
                  Saya setuju data latihan disimpan pribadi hanya untuk akun
                  saya dan memahami Cadenza adalah panduan kebugaran umum, bukan
                  nasihat medis.
                </span>
              </label>

              <Button
                type="submit"
                variant="primary"
                className="w-full gap-2"
                disabled={isSubmitting || cooldown > 0}
              >
                <span>
                  {isSubmitting
                    ? "Mengirim tautan..."
                    : cooldown > 0
                      ? `Kirim ulang dalam ${cooldown} detik`
                      : "Kirim Tautan Masuk"}
                </span>
                {!isSubmitting && cooldown === 0 ? (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                ) : null}
              </Button>
            </form>

            <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Watch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Garmin · COROS · Strava · .FIT</span>
              </span>
              <span className="font-mono font-semibold text-foreground">
                Privat
              </span>
            </div>
          </BentoCard>
        </section>
      </div>
    </main>
  );
}
