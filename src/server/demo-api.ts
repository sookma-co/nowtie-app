import "server-only";
import { NextResponse } from "next/server";
import { isSameOrigin } from "@/server/same-origin";
import { demoConfigured, demoRateOk } from "@/server/demo-push";
import { ipKey } from "@/server/tokens";

/** Shared guard for demo endpoints: same origin, keys present, rate limit, small JSON body. */
export async function readDemoJson(req: Request): Promise<{ body: unknown } | { error: NextResponse }> {
  if (!isSameOrigin(req)) return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  if (!demoConfigured()) return { error: NextResponse.json({ error: "push keys missing" }, { status: 503 }) };
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!demoRateOk(ipKey(ip))) return { error: NextResponse.json({ error: "too-many" }, { status: 429 }) };
  const text = await req.text();
  if (text.length > 6000) return { error: NextResponse.json({ error: "too-large" }, { status: 413 }) };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: NextResponse.json({ error: "invalid" }, { status: 400 }) };
  }
}

export const bad = () => NextResponse.json({ error: "invalid" }, { status: 400 });
