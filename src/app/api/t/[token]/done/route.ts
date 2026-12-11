import { NextResponse } from "next/server";
import { customerDone } from "@/server/customer";
import { isSameOrigin } from "@/server/same-origin";

export async function POST(req: Request, ctx: RouteContext<"/api/t/[token]/done">) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { token } = await ctx.params;
  const ok = await customerDone(token);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
