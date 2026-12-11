import { NextResponse } from "next/server";
import { getTicketView } from "@/server/customer";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(_req: Request, ctx: RouteContext<"/api/t/[token]">) {
  const { token } = await ctx.params;
  const view = await getTicketView(token);
  if (!view) return NextResponse.json({ error: "not-found" }, { status: 404, headers: noStore });
  return NextResponse.json(view, { headers: noStore });
}
