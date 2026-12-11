import { NextResponse } from "next/server";
import { removePushSubscription, savePushSubscription } from "@/server/customer";
import { isSameOrigin } from "@/server/same-origin";

const statusFor = { ok: 200, "not-found": 404, invalid: 400, closed: 409, "too-many": 429 } as const;

export async function POST(req: Request, ctx: RouteContext<"/api/t/[token]/push">) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { token } = await ctx.params;
  const text = await req.text();
  if (text.length > 4000) return NextResponse.json({ error: "too-large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const result = await savePushSubscription(token, body);
  return NextResponse.json({ result }, { status: statusFor[result] });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/t/[token]/push">) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { token } = await ctx.params;
  const ok = await removePushSubscription(token);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
