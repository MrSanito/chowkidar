import { NextResponse } from "next/server";
import { getSession, type SessionPayload } from "@/features/auth/lib/session";

export async function requireApiSession(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session };
}
