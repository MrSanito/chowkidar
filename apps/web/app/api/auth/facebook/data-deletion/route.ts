import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@mpp/db";

export const runtime = "nodejs";

interface MetaSignedRequestPayload {
  algorithm?: string;
  user_id?: string;
}

function parseSignedRequest(
  signedRequest: string,
  appSecret: string
): MetaSignedRequestPayload | null {
  const parts = signedRequest.split(".");
  if (parts.length !== 2) return null;

  const [encodedSig, encodedPayload] = parts;
  if (!encodedSig || !encodedPayload) return null;

  const sig = Buffer.from(encodedSig, "base64url");
  const expectedSig = createHmac("sha256", appSecret).update(encodedPayload).digest();

  if (sig.length !== expectedSig.length || !timingSafeEqual(sig, expectedSig)) {
    return null;
  }

  let payload: MetaSignedRequestPayload;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as MetaSignedRequestPayload;
  } catch {
    return null;
  }

  if (payload.algorithm?.toUpperCase() !== "HMAC-SHA256") {
    return null;
  }

  return payload;
}

export async function POST(req: NextRequest) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) {
    return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
  }

  const formData = await req.formData().catch(() => null);
  const signedRequest = formData?.get("signed_request");

  if (typeof signedRequest !== "string" || signedRequest.length === 0) {
    return NextResponse.json({ error: "Missing signed_request" }, { status: 400 });
  }

  const payload = parseSignedRequest(signedRequest, appSecret);
  if (!payload || typeof payload.user_id !== "string" || payload.user_id.length === 0) {
    return NextResponse.json({ error: "Invalid signed_request" }, { status: 400 });
  }

  await prisma.user.deleteMany({
    where: { metaUserId: payload.user_id },
  });

  const confirmationCode = randomUUID();
  const baseUrl = (process.env.APP_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, "");
  const statusUrl = `${baseUrl}/data-deletion?code=${encodeURIComponent(confirmationCode)}`;

  return NextResponse.json({
    url: statusUrl,
    confirmation_code: confirmationCode,
  });
}
