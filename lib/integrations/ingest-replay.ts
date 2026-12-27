import { hashSha256Hex } from "@/lib/auth/token-crypto";

export const INGEST_REPLAY_WINDOW_SECONDS = 300; // 5 minutes clock skew / replay window

export interface AntiReplayCheckInput {
  timestampHeader: string | null;
  nonceHeader: string | null;
  nowMs?: number;
  strictMode?: boolean;
}

export type AntiReplayValidationResult =
  | {
      ok: true;
      usedReplayHeaders: boolean;
      nonceHash: string | null;
      expiresAtIso: string | null;
    }
  | {
      ok: false;
      status: 400 | 401;
      error: string;
    };

/**
 * Pure timestamp & nonce validator for Apple Watch HealthFit / Shortcut bridge (FR-66):
 * - If anti-replay headers are provided (or strictMode is enabled), enforces a +-300s timestamp
 *   window and a >=12-char unique nonce hashed with SHA-256 before persistence.
 * - Keeps un-headered legacy HealthFit uploads backward-compatible unless strictMode=true.
 */
export function validateIngestAntiReplayHeaders(
  input: AntiReplayCheckInput,
): AntiReplayValidationResult {
  const tsRaw = input.timestampHeader?.trim() ?? "";
  const nonceRaw = input.nonceHeader?.trim() ?? "";
  const hasAnyHeader = tsRaw.length > 0 || nonceRaw.length > 0;

  if (!hasAnyHeader) {
    if (input.strictMode) {
      return {
        ok: false,
        status: 401,
        error:
          "Header anti-replay (x-cadenza-timestamp & x-cadenza-nonce) wajib disertakan.",
      };
    }
    return {
      ok: true,
      usedReplayHeaders: false,
      nonceHash: null,
      expiresAtIso: null,
    };
  }

  if (!tsRaw || !nonceRaw || nonceRaw.length < 12 || nonceRaw.length > 160) {
    return {
      ok: false,
      status: 400,
      error:
        "Header x-cadenza-timestamp dan x-cadenza-nonce (minimal 12 karakter) harus valid.",
    };
  }

  const parsedTimestampMs = /^\d{10,13}$/.test(tsRaw)
    ? tsRaw.length <= 10
      ? Number(tsRaw) * 1000
      : Number(tsRaw)
    : Date.parse(tsRaw);

  if (!Number.isFinite(parsedTimestampMs)) {
    return {
      ok: false,
      status: 400,
      error: "Format x-cadenza-timestamp tidak valid.",
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const diffSec = Math.abs(nowMs - parsedTimestampMs) / 1000;
  if (diffSec > INGEST_REPLAY_WINDOW_SECONDS) {
    return {
      ok: false,
      status: 401,
      error:
        "Permintaan sinkronisasi kedaluwarsa (melebihi batas 5 menit anti-replay).",
    };
  }

  const expiresAtIso = new Date(
    nowMs + INGEST_REPLAY_WINDOW_SECONDS * 3 * 1000,
  ).toISOString();

  return {
    ok: true,
    usedReplayHeaders: true,
    nonceHash: hashSha256Hex(nonceRaw),
    expiresAtIso,
  };
}
