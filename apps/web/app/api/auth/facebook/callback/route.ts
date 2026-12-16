import { NextRequest, NextResponse } from "next/server";
import { encryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import {
  exchangeCodeForShortToken,
  exchangeForLongLivedToken,
  fetchMetaProfile,
} from "@mpp/meta";
import { isAllowedMetaUser } from "@/features/auth/lib/allowlist";
import {
  createSessionToken,
  getSessionCookieOptions,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/features/auth/lib/session";
import { syncUserPages } from "@/features/auth/lib/sync-pages";

export const runtime = "nodejs";

function redirectWithError(req: NextRequest, errorCode: string) {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", errorCode);
  const res = NextResponse.redirect(url);
  res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
  return res;
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const oauthError = searchParams.get("error");
  if (oauthError) {
    return redirectWithError(req, "oauth_cancelled");
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const savedState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return redirectWithError(req, "invalid_state");
  }

  try {
    const shortToken = await exchangeCodeForShortToken(code);
    const { accessToken: longToken } = await exchangeForLongLivedToken(shortToken);
    const profile = await fetchMetaProfile(longToken);

    if (!isAllowedMetaUser(profile.id)) {
      return redirectWithError(req, "unauthorized");
    }

    const user = await prisma.user.upsert({
      where: { metaUserId: profile.id },
      update: {
        name: profile.name,
        longLivedUserTokenEnc: encryptToken(longToken),
        tokenStatus: "active",
        lastLoginAt: new Date(),
      },
      create: {
        metaUserId: profile.id,
        name: profile.name,
        longLivedUserTokenEnc: encryptToken(longToken),
        tokenStatus: "active",
      },
    });

    await syncUserPages(user.id, longToken);

    const sessionToken = await createSessionToken({
      userId: user.id,
      metaUserId: user.metaUserId,
    });

    const response = NextResponse.redirect(new URL("/dashboard", req.url));
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
    return response;
  } catch (err) {
    const cause = err instanceof Error ? (err as Error & { cause?: unknown }).cause : undefined;
    console.error(
      "Facebook OAuth callback failed:",
      err instanceof Error ? err.message : err,
      cause ?? ""
    );
    return redirectWithError(req, "auth_failed");
  }
}
