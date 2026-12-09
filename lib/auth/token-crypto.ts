import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const VERSION_PREFIX = "v1";

function deriveAes256Key(secret: string): Buffer {
  const trimmed = secret.trim();
  if (!trimmed) {
    throw new Error("Kunci enkripsi token tidak boleh kosong.");
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  return createHash("sha256").update(trimmed, "utf8").digest();
}

export function getServerTokenEncryptionKey(): string {
  const explicit = process.env.TOKEN_ENCRYPTION_KEY;
  if (explicit && explicit.trim().length >= 16) {
    return explicit.trim();
  }
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.NODE_ENV !== "production" && fallback) {
    return fallback;
  }
  throw new Error(
    "TOKEN_ENCRYPTION_KEY belum diatur di environment server (minimal 16 karakter atau 64-hex).",
  );
}

export function encryptSecret(plaintext: string, secret: string): string {
  const key = deriveAes256Key(secret);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    VERSION_PREFIX,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptSecret(payload: string, secret: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Format token terenkripsi tidak valid.");
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const key = deriveAes256Key(secret);
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

export function hashSha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}
