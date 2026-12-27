import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/db/server";
import {
  buildFitbitAuthorizeUrl,
  generateFitbitPkcePair,
  getFitbitConfig,
} from "@/lib/integrations/fitbit/client";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(
      new URL("/login?redirect=/profile", request.url),
    );
  }

  const config = getFitbitConfig();
  if (!config.configured) {
    return NextResponse.redirect(
      new URL("/profile?fitbit=not_configured", request.url),
    );
  }

  const state = randomBytes(24).toString("base64url");
  const { codeVerifier, codeChallenge } = generateFitbitPkcePair();
  const redirectUri = new URL(
    "/api/integrations/fitbit/callback",
    request.url,
  ).toString();

  const authorizeUrl = buildFitbitAuthorizeUrl({
    redirectUri,
    state,
    codeChallenge,
  });

  const response = NextResponse.redirect(authorizeUrl);
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  };
  response.cookies.set("cadenza_fitbit_state", state, cookieOpts);
  response.cookies.set("cadenza_fitbit_pkce", codeVerifier, cookieOpts);
  return response;
}
