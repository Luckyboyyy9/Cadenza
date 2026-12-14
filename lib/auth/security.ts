import { z } from "zod";

const DISALLOWED_REDIRECT_PREFIXES = ["/login", "/auth"];

/**
 * Prevents open-redirect vulnerabilities (adopted from KORA LoginPage).
 * Accepts only same-origin relative paths and blocks protocol-relative URLs,
 * backslash tricks, and auth loop targets.
 */
export function resolveSafeRedirect(
  rawRedirect: string | null | undefined,
  fallback = "/today",
): string {
  if (!rawRedirect) return fallback;
  const candidate = rawRedirect.trim();

  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.startsWith("/\\") ||
    candidate.includes("\\")
  ) {
    return fallback;
  }

  const pathname = candidate.split("?")[0]?.split("#")[0] ?? "";
  if (
    DISALLOWED_REDIRECT_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return candidate;
}

/**
 * Masks email addresses before any diagnostic display (adopted from KORA auth router).
 */
export function maskEmail(email: string): string {
  const parts = email.trim().split("@");
  if (parts.length !== 2) return "***";
  const [local, domain] = parts;
  if (!local || !domain) return "***";
  const visible = local.length > 1 ? `${local[0]}***` : "*";
  return `${visible}@${domain}`;
}

export const emailInputSchema = z
  .string()
  .trim()
  .min(1, "Alamat email wajib diisi.")
  .max(254, "Alamat email terlalu panjang.")
  .email("Format alamat email tidak valid.");

export const magicLinkSchema = z.object({
  email: emailInputSchema,
  acceptedPrivacy: z.literal(true, {
    error:
      "Setujui kebijakan privasi dan pernyataan non-medis terlebih dahulu.",
  }),
});

export type MagicLinkInput = z.infer<typeof magicLinkSchema>;

export const passwordSignInSchema = z.object({
  email: emailInputSchema,
  password: z
    .string()
    .min(1, "Kata sandi wajib diisi.")
    .min(6, "Kata sandi minimal 6 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export type PasswordSignInInput = z.infer<typeof passwordSignInSchema>;

export const passwordSignUpSchema = z
  .object({
    email: emailInputSchema,
    password: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .max(128, "Kata sandi terlalu panjang."),
    confirmPassword: z
      .string()
      .min(1, "Konfirmasi kata sandi wajib diisi.")
      .max(128, "Konfirmasi kata sandi terlalu panjang."),
    acceptedPrivacy: z.literal(true, {
      error:
        "Setujui kebijakan privasi dan pernyataan non-medis terlebih dahulu.",
    }),
  })
  .refine((val) => val.password === val.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi belum cocok.",
  });

export type PasswordSignUpInput = z.infer<typeof passwordSignUpSchema>;

export const resetPasswordSchema = z.object({
  email: emailInputSchema,
});

export const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .max(128, "Kata sandi terlalu panjang."),
    confirmPassword: z
      .string()
      .min(1, "Konfirmasi kata sandi wajib diisi.")
      .max(128, "Konfirmasi kata sandi terlalu panjang."),
  })
  .refine((val) => val.password === val.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi belum cocok.",
  });

/**
 * Maps raw auth errors into safe Indonesian user-facing messages
 * without leaking account existence or internal error stacks.
 */
export function friendlyAuthErrorMessage(err: unknown): string {
  const message =
    err instanceof Error
      ? err.message.toLowerCase()
      : String(err).toLowerCase();

  if (
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("over_email_send_rate_limit")
  ) {
    return "Terlalu banyak permintaan masuk. Tunggu beberapa saat lalu coba lagi.";
  }

  if (
    message.includes("invalid login credentials") ||
    message.includes("invalid_credentials")
  ) {
    return "Email atau kata sandi belum cocok. Jika dulu kamu mendaftar dengan Tautan Email, klik Lupa Kata Sandi atau masuk lewat Tautan Email lalu atur sandi di Profil.";
  }

  if (
    message.includes("email not confirmed") ||
    message.includes("email_not_confirmed")
  ) {
    return "Email kamu belum dikonfirmasi. Buka kotak masuk atau folder spam email untuk mengetuk tautan konfirmasi.";
  }

  if (
    message.includes("user already registered") ||
    message.includes("already been registered") ||
    message.includes("user_already_exists")
  ) {
    return "Email ini sudah terdaftar. Silakan pindah ke tab Masuk Akun atau gunakan Lupa Kata Sandi.";
  }

  if (
    message.includes("same_password") ||
    message.includes("different from the old password")
  ) {
    return "Kata sandi baru harus berbeda dari kata sandi sebelumnya.";
  }

  if (
    message.includes("weak_password") ||
    message.includes("password should be at least")
  ) {
    return "Kata sandi terlalu singkat. Gunakan minimal 8 karakter.";
  }

  if (message.includes("invalid") && message.includes("email")) {
    return "Format alamat email tidak valid. Periksa kembali email kamu.";
  }

  if (message.includes("expired") || message.includes("otp_expired")) {
    return "Tautan masuk sudah kedaluwarsa atau pernah dipakai. Minta tautan baru di bawah.";
  }

  return "Gagal memproses permintaan masuk. Periksa koneksi internet dan coba lagi.";
}
