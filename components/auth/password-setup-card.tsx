"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/db/client";
import {
  friendlyAuthErrorMessage,
  updatePasswordSchema,
} from "@/lib/auth/security";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";

interface PasswordSetupCardProps {
  highlightSetup?: boolean;
}

export function PasswordSetupCard({
  highlightSetup = false,
}: PasswordSetupCardProps) {
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [savedSuccess, setSavedSuccess] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    setErrorMessage("");
    setSavedSuccess(false);

    const parsed = updatePasswordSchema.safeParse({
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Periksa kembali kata sandi baru kamu.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        setErrorMessage(friendlyAuthErrorMessage(error));
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setSavedSuccess(true);
      toast.success(
        "Kata sandi berhasil disimpan. Kamu sekarang bisa masuk langsung pakai email dan kata sandi di aplikasi PWA.",
      );
    } catch (err: unknown) {
      setErrorMessage(friendlyAuthErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BentoCard
      id="password-setup"
      className={`space-y-4 ${
        highlightSetup ? "ring-offset-bg ring-2 ring-primary ring-offset-2" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Kata Sandi Akun PWA</span>
        </div>
        <StickerChip variant={highlightSetup ? "volt" : "outline"}>
          {highlightSetup ? "Pemulihan Aktif" : "Masuk Cepat"}
        </StickerChip>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        {highlightSetup
          ? "Tautan pemulihan terverifikasi. Buat kata sandi baru di bawah agar kamu bisa masuk langsung lewat aplikasi PWA."
          : "Atur atau perbarui kata sandi akun kamu supaya tidak perlu membuka email setiap kali masuk di aplikasi PWA."}
      </p>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 p-3 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {savedSuccess ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-xs text-foreground"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-success-strong"
            aria-hidden="true"
          />
          <span>
            Kata sandi berhasil diperbarui dan siap dipakai untuk masuk di layar
            login.
          </span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="profile-new-password"
            className="block text-xs font-semibold text-foreground"
          >
            Kata Sandi Baru
          </label>
          <div className="relative flex items-center">
            <input
              id="profile-new-password"
              name="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 pr-12 pl-3.5 text-sm text-foreground placeholder:text-muted/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? "Sembunyikan kata sandi baru"
                  : "Tampilkan kata sandi baru"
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

        <div className="space-y-1.5">
          <label
            htmlFor="profile-confirm-password"
            className="block text-xs font-semibold text-foreground"
          >
            Ulangi Kata Sandi Baru
          </label>
          <div className="relative flex items-center">
            <input
              id="profile-confirm-password"
              name="confirmNewPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ketik ulang kata sandi"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 pr-12 pl-3.5 text-sm text-foreground placeholder:text-muted/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm
                  ? "Sembunyikan konfirmasi kata sandi"
                  : "Tampilkan konfirmasi kata sandi"
              }
              className="absolute right-0.5 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          variant="secondary"
          className="w-full"
          disabled={isSaving}
        >
          {isSaving ? "Menyimpan..." : "Simpan Kata Sandi"}
        </Button>
      </form>
    </BentoCard>
  );
}
