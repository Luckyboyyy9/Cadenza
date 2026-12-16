import { describe, expect, it } from "vitest";
import {
  SESSION_DURATION_DAYS,
  SESSION_MAX_AGE_SECONDS,
  getSessionCookieOptions,
  isSupabaseAuthCookieName,
  withSessionCookieOptions,
} from "@/lib/auth/session-config";

describe("auth session persistence config (7 days)", () => {
  it("sets a 7-day (604,800 seconds) session maxAge", () => {
    expect(SESSION_DURATION_DAYS).toBe(7);
    expect(SESSION_MAX_AGE_SECONDS).toBe(604_800);

    const prodOpts = getSessionCookieOptions(true);
    expect(prodOpts).toEqual({
      path: "/",
      sameSite: "lax",
      maxAge: 604_800,
      secure: true,
    });

    const devOpts = getSessionCookieOptions(false);
    expect(devOpts.secure).toBe(false);
    expect(devOpts.maxAge).toBe(604_800);
  });

  it("enforces 7-day maxAge on normal writes while preserving maxAge 0 for sign-out", () => {
    const normal = withSessionCookieOptions({ httpOnly: false }, true);
    expect(normal.maxAge).toBe(604_800);
    expect(normal.path).toBe("/");
    expect(normal.sameSite).toBe("lax");
    expect(normal.secure).toBe(true);

    const clearing = withSessionCookieOptions({ maxAge: 0 }, true);
    expect(clearing.maxAge).toBe(0);
  });

  it("identifies Supabase auth token cookies accurately", () => {
    expect(isSupabaseAuthCookieName("sb-dbohfimyumcvdqorrdmv-auth-token")).toBe(
      true,
    );
    expect(
      isSupabaseAuthCookieName("sb-dbohfimyumcvdqorrdmv-auth-token.0"),
    ).toBe(true);
    expect(isSupabaseAuthCookieName("cadenza_strava_state")).toBe(false);
    expect(isSupabaseAuthCookieName("theme")).toBe(false);
  });
});
