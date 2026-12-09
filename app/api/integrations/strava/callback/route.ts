import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqualStrings } from "@/lib/auth/token-crypto";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { exchangeStravaCode } from "@/lib/integrations/strava/client";
import {
  backfillStrava8Weeks,
  saveStravaTokens,
} from "@/services/strava-sync.service";

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(
      new URL("/login?redirect=/profile", request.url),
    );
  }

  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const errorParam = searchParams.get("error");
  const expectedState = request.cookies.get("cadenza_strava_state")?.value;

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(
      new URL(`/profile?strava=${encodeURIComponent(reason)}`, request.url),
    );
    res.cookies.delete("cadenza_strava_state");
    return res;
  };

  if (errorParam) {
    return failRedirect("access_denied");
  }

  if (
    !code ||
    !state ||
    !expectedState ||
    !timingSafeEqualStrings(state, expectedState)
  ) {
    return failRedirect("invalid_state");
  }

  try {
    const tokenData = await exchangeStravaCode(code);
    const supabase = await createClient();

    await saveStravaTokens({
      supabase,
      userId: user.id,
      tokenData,
    });

    const summary = await backfillStrava8Weeks({
      supabase,
      userId: user.id,
    });

    const res = NextResponse.redirect(
      new URL(
        `/profile?strava=connected&imported=${summary.importedCount}&matched=${summary.matchedCount}`,
        request.url,
      ),
    );
    res.cookies.delete("cadenza_strava_state");
    return res;
  } catch {
    return failRedirect("exchange_failed");
  }
}
