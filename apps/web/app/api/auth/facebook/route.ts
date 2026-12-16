import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getFacebookAuthUrl } from "@mpp/meta";
import { OAUTH_STATE_COOKIE_NAME } from "@/features/auth/lib/session";

export const runtime = "nodejs";

export async function GET() {
  const state = randomUUID();
  const authUrl = getFacebookAuthUrl(state);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  });

  return response;
}
