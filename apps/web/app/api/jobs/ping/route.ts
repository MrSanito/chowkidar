import { NextRequest, NextResponse } from "next/server";
import { Receiver } from "@upstash/qstash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;

  if (!currentSigningKey || !nextSigningKey) {
    return NextResponse.json(
      { error: "Missing QStash signing keys in environment." },
      { status: 500 }
    );
  }

  const signature = req.headers.get("upstash-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing upstash-signature header" }, { status: 401 });
  }

  const rawBody = await req.text();
  const receiver = new Receiver({ currentSigningKey, nextSigningKey });

  try {
    const isValid = await receiver.verify({
      signature,
      body: rawBody,
      url: req.url,
    });
    if (!isValid) {
      return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: "QStash signature verification failed", detail: err instanceof Error ? err.message : undefined },
      { status: 401 }
    );
  }

  let parsed: unknown = rawBody;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    // keep raw string
  }

  const messageId = req.headers.get("upstash-message-id") ?? null;
  console.log("QStash ping verified:", { messageId, body: parsed });

  return NextResponse.json({
    ok: true,
    verified: true,
    messageId,
    receivedAt: new Date().toISOString(),
    body: parsed,
  });
}
