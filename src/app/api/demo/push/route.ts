import { NextResponse, after } from "next/server";
import { isSameOrigin } from "@/server/same-origin";
import { demoConfigured, demoRateOk, demoRequestSchema, sendDemoPush } from "@/server/demo-push";
import { ipKey } from "@/server/tokens";

export const maxDuration = 30;
const DELAY_MS = 10_000;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!demoConfigured()) return NextResponse.json({ error: "push keys missing" }, { status: 503 });
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!demoRateOk(ipKey(ip))) return NextResponse.json({ error: "too-many" }, { status: 429 });

  const text = await req.text();
  if (text.length > 4000) return NextResponse.json({ error: "too-large" }, { status: 413 });
  let parsed;
  try {
    parsed = demoRequestSchema.safeParse(JSON.parse(text));
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const data = parsed.data;
  after(async () => {
    await new Promise((r) => setTimeout(r, DELAY_MS));
    await sendDemoPush(data);
  });
  return NextResponse.json({ ok: true, inSeconds: DELAY_MS / 1000 });
}
