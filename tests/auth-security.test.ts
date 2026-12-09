import { describe, it, expect } from "vitest";
import {
  friendlyAuthErrorMessage,
  magicLinkSchema,
  maskEmail,
  resolveSafeRedirect,
} from "@/lib/auth/security";

describe("Auth Security & Privacy Helpers", () => {
  describe("resolveSafeRedirect", () => {
    it("allows valid relative app routes", () => {
      expect(resolveSafeRedirect("/today")).toBe("/today");
      expect(resolveSafeRedirect("/plan/123?week=2")).toBe("/plan/123?week=2");
      expect(resolveSafeRedirect("  /onboarding  ")).toBe("/onboarding");
    });

    it("blocks open-redirect payloads and auth loops", () => {
      expect(resolveSafeRedirect("https://evil.example/phish")).toBe("/today");
      expect(resolveSafeRedirect("//evil.example/phish")).toBe("/today");
      expect(resolveSafeRedirect("/\\evil.example")).toBe("/today");
      expect(resolveSafeRedirect("/today\\evil")).toBe("/today");
      expect(resolveSafeRedirect("/login")).toBe("/today");
      expect(resolveSafeRedirect("/auth/callback?code=123")).toBe("/today");
      expect(resolveSafeRedirect("")).toBe("/today");
      expect(resolveSafeRedirect(null)).toBe("/today");
    });
  });

  describe("maskEmail", () => {
    it("masks local part while preserving domain", () => {
      expect(maskEmail("pelari@cadenza.id")).toBe("p***@cadenza.id");
      expect(maskEmail("a@cadenza.id")).toBe("*@cadenza.id");
      expect(maskEmail("invalid-email")).toBe("***");
    });
  });

  describe("magicLinkSchema", () => {
    it("requires valid email and privacy consent", () => {
      expect(
        magicLinkSchema.safeParse({
          email: "Rani@Example.ID",
          acceptedPrivacy: true,
        }).success,
      ).toBe(true);

      expect(
        magicLinkSchema.safeParse({
          email: "bukan-email",
          acceptedPrivacy: true,
        }).success,
      ).toBe(false);

      expect(
        magicLinkSchema.safeParse({
          email: "rani@example.id",
          acceptedPrivacy: false,
        }).success,
      ).toBe(false);
    });
  });

  describe("friendlyAuthErrorMessage", () => {
    it("returns safe Indonesian messages without leaking raw details", () => {
      expect(
        friendlyAuthErrorMessage(new Error("over_email_send_rate_limit")),
      ).toContain("Terlalu banyak permintaan");
      expect(friendlyAuthErrorMessage(new Error("otp_expired"))).toContain(
        "kedaluwarsa",
      );
      expect(
        friendlyAuthErrorMessage(new Error("Database connection stack xyz")),
      ).not.toContain("Database connection stack xyz");
    });
  });
});
