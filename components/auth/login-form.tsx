"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Watch,
  Wind,
} from "lucide-react";
import { createClient } from "@/lib/db/client";
import {
  friendlyAuthErrorMessage,
  magicLinkSchema,
  maskEmail,
  passwordSignInSchema,
  passwordSignUpSchema,
  resetPasswordSchema,
  resolveSafeRedirect,
} from "@/lib/auth/security";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import {
  SegmentedTabs,
  type SegmentedTabOption,
} from "@/components/ui/segmented-tabs";
import { StickerChip } from "@/components/ui/sticker-chip";

type AuthMode = "signin" | "signup" | "forgot" | "magic";

interface LoginFormProps {
  initialRedirect: string;
  initialError?: string;
  initialMode?: AuthMode;
}

const RESEND_COOLDOWN_SECONDS = 60;

const PRIMARY_TABS: ReadonlyArray<SegmentedTabOption<"signin" | "signup">> = [
  { value: "signin", label: "Masuk Akun" },
  { value: "signup", label: "Daftar Baru" },
];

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

export function LoginForm({
  initialRedirect,
  initialError,
  initialMode = "signin",
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = React.useState<AuthMode>(initialMode);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState(initialError ?? "");
  const [statusNotice, setStatusNotice] = React.useState<{
    title: string;
    detail: string;
  } | null>(null);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage("");
    setStatusNotice(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    if ((mode === "forgot" || mode === "magic") && cooldown > 0) return;

    setErrorMessage("");
    setStatusNotice(null);

    const safeNext = resolveSafeRedirect(initialRedirect);
    const supabase = createClient();

    if (mode === "signin") {
      const parsed = passwordSignInSchema.safeParse({ email, password });
      if (!parsed.success) {
        setErrorMessage(
          parsed.error.issues[0]?.message ??
            "Periksa kembali email dan kata sandi kamu.",
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });

        if (error) {
          setErrorMessage(friendlyAuthErrorMessage(error));
          return;
        }

        router.replace(safeNext);
        router.refresh();
      } catch (err: unknown) {
        setErrorMessage(friendlyAuthErrorMessage(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === "signup") {
      const parsed = passwordSignUpSchema.safeParse({
        email,
        password,
        confirmPassword,
        acceptedPrivacy,
      });
      if (!parsed.success) {
        setErrorMessage(
          parsed.error.issues[0]?.message ??
            "Periksa kembali formulir pendaftaran kamu.",
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        callbackUrl.searchParams.set("next", safeNext);

        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: callbackUrl.toString(),
          },
        });

        if (error) {
          setErrorMessage(friendlyAuthErrorMessage(error));
          return;
        }

        if (data.session) {
          router.replace(safeNext);
          router.refresh();
          return;
        }

        const masked = maskEmail(parsed.data.email);
        setStatusNotice({
          title: "Cek email konfirmasi pendaftaran",
          detail: `Tautan verifikasi dikirim ke ${masked}. Ketuk tautannya sekali, lalu kamu bisa masuk langsung memakai email dan kata sandi di aplikasi PWA.`,
        });
        setCooldown(RESEND_COOLDOWN_SECONDS);
      } catch (err: unknown) {
        setErrorMessage(friendlyAuthErrorMessage(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === "forgot") {
      const parsed = resetPasswordSchema.safeParse({ email });
      if (!parsed.success) {
        setErrorMessage(
          parsed.error.issues[0]?.message ??
            "Masukkan alamat email akun yang valid.",
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        callbackUrl.searchParams.set("next", "/profile?setupPassword=1");

        const { error } = await supabase.auth.resetPasswordForEmail(
          parsed.data.email,
          {
            redirectTo: callbackUrl.toString(),
          },
        );

        if (error) {
          setErrorMessage(friendlyAuthErrorMessage(error));
          return;
        }

        const masked = maskEmail(parsed.data.email);
        setStatusNotice({
          title: "Tautan atur ulang kata sandi dikirim",
          detail: `Jika ${masked} terdaftar, buka email tersebut lalu ketuk tautan pemulihan untuk membuat kata sandi baru di Profil.`,
        });
        setCooldown(RESEND_COOLDOWN_SECONDS);
      } catch (err: unknown) {
        setErrorMessage(friendlyAuthErrorMessage(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Fallback: Magic Link passwordless sign-in for existing users without a password yet
    const parsed = magicLinkSchema.safeParse({
      email,
      acceptedPrivacy,
    });

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Periksa kembali data masuk kamu.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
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

      const masked = maskEmail(parsed.data.email);
      setStatusNotice({
        title: "Tautan masuk dikirim",
        detail: `Jika alamat ${masked} valid, buka email kamu dan ketuk tautan masuknya. Setelah masuk, atur kata sandi di halaman Profil supaya login di PWA lebih praktis.`,
      });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setErrorMessage(friendlyAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const headingTitle =
    mode === "signup"
      ? "Buat Akun Cadenza"
      : mode === "forgot"
        ? "Atur Ulang Kata Sandi"
        : mode === "magic"
          ? "Masuk Lewat Tautan Email"
          : "Masuk ke Cadenza";

  const headingSubtitle =
    mode === "signup"
      ? "Daftar satu kali dengan email dan kata sandi agar cepat masuk di web maupun aplikasi PWA."
      : mode === "forgot"
        ? "Kami kirim tautan pemulihan untuk membuat kata sandi baru akun kamu."
        : mode === "magic"
          ? "Masukkan email untuk menerima tautan masuk sekali pakai tanpa kata sandi."
          : "Gunakan email dan kata sandi kamu untuk langsung membuka jadwal latihan di PWA.";

  const primaryButtonLabel = isSubmitting
    ? mode === "signup"
      ? "Mendaftarkan akun..."
      : mode === "forgot" || mode === "magic"
        ? "Mengirim email..."
        : "Sedang masuk..."
    : mode === "signup"
      ? "Buat Akun Cadenza"
      : mode === "forgot"
        ? cooldown > 0
          ? `Kirim ulang dalam ${cooldown} detik`
          : "Kirim Tautan Pemulihan"
        : mode === "magic"
          ? cooldown > 0
            ? `Kirim ulang dalam ${cooldown} detik`
            : "Kirim Tautan Masuk"
          : "Masuk ke Cadenza";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-8 lg:px-8">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left editorial showcase on desktop */}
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

        {/* Right authentication card */}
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

          <BentoCard variant="raised" className="space-y-5 p-6">
            {mode === "signin" || mode === "signup" ? (
              <SegmentedTabs
                options={PRIMARY_TABS}
                value={mode}
                onChange={switchMode}
                ariaLabel="Pilih mode masuk atau daftar akun"
                layoutGroupId="cadenza-login-mode"
                className="flex w-full [&>button]:flex-1"
              />
            ) : (
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kembali ke Email &amp; Kata Sandi</span>
              </button>
            )}

            <header className="space-y-1.5">
              <h2 className="font-display text-2xl leading-tight font-bold">
                {headingTitle}
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {headingSubtitle}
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

            {statusNotice ? (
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
                  <p className="font-semibold">{statusNotice.title}</p>
                  <p className="text-xs leading-relaxed text-muted">
                    {statusNotice.detail}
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

              {mode === "signin" || mode === "signup" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block font-sans text-sm font-semibold text-foreground"
                    >
                      Kata Sandi
                    </label>
                    {mode === "signin" ? (
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="inline-flex min-h-[44px] cursor-pointer items-center px-1 text-xs font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                      >
                        Lupa kata sandi?
                      </button>
                    ) : null}
                  </div>
                  <div className="relative flex items-center">
                    <Lock
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        mode === "signup" ? "new-password" : "current-password"
                      }
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "signup"
                          ? "Minimal 8 karakter"
                          : "Masukkan kata sandi"
                      }
                      className="min-h-[48px] w-full rounded-xl border border-border bg-surface-2 pr-12 pl-10 font-sans text-base text-foreground placeholder:text-muted/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="absolute right-0.5 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              ) : null}

              {mode === "signup" ? (
                <div className="space-y-2">
                  <label
                    htmlFor="login-confirm-password"
                    className="block font-sans text-sm font-semibold text-foreground"
                  >
                    Ulangi Kata Sandi
                  </label>
                  <div className="relative flex items-center">
                    <Lock
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="login-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi"
                      className="min-h-[48px] w-full rounded-xl border border-border bg-surface-2 pr-12 pl-10 font-sans text-base text-foreground placeholder:text-muted/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Sembunyikan konfirmasi kata sandi"
                          : "Tampilkan konfirmasi kata sandi"
                      }
                      className="absolute right-0.5 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              ) : null}

              {mode === "signup" || mode === "magic" ? (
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
                    saya dan memahami Cadenza adalah panduan kebugaran umum,
                    bukan nasihat medis.
                  </span>
                </label>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                className="w-full gap-2"
                disabled={
                  isSubmitting ||
                  ((mode === "forgot" || mode === "magic") && cooldown > 0)
                }
              >
                <span>{primaryButtonLabel}</span>
                {!isSubmitting &&
                !((mode === "forgot" || mode === "magic") && cooldown > 0) ? (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                ) : null}
              </Button>
            </form>

            {mode === "signin" ? (
              <div className="space-y-2 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => switchMode("magic")}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  Masuk tanpa sandi pakai Tautan Email
                </button>
                <p className="text-[11px] leading-relaxed text-muted">
                  Data latihan disimpan pribadi untuk akunmu. Koneksi jam Garmin
                  dihubungkan di menu Profil setelah masuk (Garmin tidak membuka
                  login publik untuk aplikasi web umum).
                </p>
              </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Watch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Garmin · COROS · Apple Watch · .FIT</span>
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
