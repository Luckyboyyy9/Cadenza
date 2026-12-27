import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { exchangeFitbitCode } from "@/lib/integrations/fitbit/client";
import {
  saveFitbitIntegrationTokens,
  syncFitbitActivities,
} from "@/services/fitbit-sync.service";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(
      new URL("/login?redirect=/profile", request.url),
    );
  }

  const url = new URL(request.url);
  const errorParam = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("cadenza_fitbit_state")?.value ?? "";
  const codeVerifier = cookieStore.get("cadenza_fitbit_pkce")?.value ?? "";

  const clearCookies = (res: NextResponse) => {
    res.cookies.delete("cadenza_fitbit_state");
    res.cookies.delete("cadenza_fitbit_pkce");
    return res;
  };

  if (errorParam || !code) {
    return clearCookies(
      NextResponse.redirect(
        new URL("/profile?fitbit=access_denied", request.url),
      ),
    );
  }

  if (!state || !expectedState || state !== expectedState || !codeVerifier) {
    return clearCookies(
      NextResponse.redirect(
        new URL("/profile?fitbit=invalid_state", request.url),
      ),
    );
  }

  try {
    const redirectUri = new URL(
      "/api/integrations/fitbit/callback",
      request.url,
    ).toString();

    const tokenData = await exchangeFitbitCode({
      code,
      codeVerifier,
      redirectUri,
    });

    const supabase = await createClient();
    await saveFitbitIntegrationTokens({
      supabase,
      userId: user.id,
      tokenData,
    });

    const syncSummary = await syncFitbitActivities({
      supabase,
      userId: user.id,
    }).catch(() => ({ importedCount: 0, matchedCount: 0 }));

    return clearCookies(
      NextResponse.redirect(
        new URL(
          `/profile?fitbit=connected&imported=${syncSummary.importedCount}&matched=${syncSummary.matchedCount}`,
          request.url,
        ),
      ),
    );
  } catch {
    return clearCookies(
      NextResponse.redirect(
        new URL("/profile?fitbit=exchange_failed", request.url),
      ),
    );
  }
}
