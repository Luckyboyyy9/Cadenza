import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/db/server";
import {
  buildStravaAuthorizeUrl,
  getStravaConfig,
} from "@/lib/integrations/strava/client";

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(
      new URL("/login?redirect=/profile", request.url),
    );
  }

  const config = getStravaConfig();
  if (!config.configured) {
    return NextResponse.redirect(
      new URL("/profile?strava=not_configured", request.url),
    );
  }

  const state = randomBytes(24).toString("base64url");
  const redirectUri = new URL(
    "/api/integrations/strava/callback",
    request.nextUrl.origin,
  ).toString();

  const authUrl = buildStravaAuthorizeUrl({
    redirectUri,
    state,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set("cadenza_strava_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
