import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/features/auth/lib/session";

export async function POST(req: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", req.url), 303);
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
