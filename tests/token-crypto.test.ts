import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  hashSha256Hex,
  timingSafeEqualStrings,
} from "@/lib/auth/token-crypto";

describe("token-crypto AES-256-GCM", () => {
  const secretHex =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  it("encrypts and decrypts OAuth tokens round-trip cleanly", () => {
    const token = "strava_access_token_sample_9911";
    const encrypted = encryptSecret(token, secretHex);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(token);
    expect(decryptSecret(encrypted, secretHex)).toBe(token);
  });

  it("rejects tampered ciphertext or wrong key via GCM authTag", () => {
    const encrypted = encryptSecret("sensitive_refresh_token", secretHex);
    const parts = encrypted.split(":");
    // Corrupt first character of ciphertext (active payload bits)
    const first = parts[3][0] === "A" ? "B" : "A";
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${first}${parts[3].slice(1)}`;

    expect(() => decryptSecret(tampered, secretHex)).toThrow();
    expect(() => decryptSecret(encrypted, "wrong_passphrase_key")).toThrow();
  });

  it("hashes consistently and compares strings timing-safely", () => {
    const h1 = hashSha256Hex("cad_watch_test_token");
    const h2 = hashSha256Hex("cad_watch_test_token");
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(timingSafeEqualStrings(h1, h2)).toBe(true);
    expect(timingSafeEqualStrings(h1, "short")).toBe(false);
  });
});
