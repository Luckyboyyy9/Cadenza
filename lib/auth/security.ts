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

export const magicLinkSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Alamat email wajib diisi.")
    .max(254, "Alamat email terlalu panjang.")
    .email("Format alamat email tidak valid."),
  acceptedPrivacy: z.literal(true, {
    error:
      "Setujui kebijakan privasi dan pernyataan non-medis terlebih dahulu.",
  }),
});

export type MagicLinkInput = z.infer<typeof magicLinkSchema>;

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
    return "Terlalu banyak permintaan tautan masuk. Tunggu beberapa saat lalu coba lagi.";
  }

  if (message.includes("invalid") && message.includes("email")) {
    return "Format alamat email tidak valid. Periksa kembali email kamu.";
  }

  if (message.includes("expired") || message.includes("otp_expired")) {
    return "Tautan masuk sudah kedaluwarsa atau pernah dipakai. Minta tautan baru di bawah.";
  }

  return "Gagal memproses permintaan masuk. Periksa koneksi internet dan coba lagi.";
}
