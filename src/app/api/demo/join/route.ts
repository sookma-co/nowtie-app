import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, readDemoJson } from "@/server/demo-api";
import { pushTo, subscriptionSchema, type Sub } from "@/server/demo-push";
import { seal, unseal } from "@/server/demo-crypto";

const schema = z.object({ token: z.string().max(3000), sub: subscriptionSchema });

/**
 * Customer turned on notifications. We hand the cashier's phone a sealed copy
 * of the customer's subscription, by push, so nothing is stored on the server.
 */
export async function POST(req: Request) {
  const r = await readDemoJson(req);
  if ("error" in r) return r.error;
  const parsed = schema.safeParse(r.body);
  if (!parsed.success) return bad();
  const order = unseal<{ n: string; c: Sub }>(parsed.data.token);
  if (!order) return NextResponse.json({ error: "expired" }, { status: 410 });

  const customerToken = seal({ n: order.n, s: parsed.data.sub });
  const delivered = await pushTo(order.c, {
    kind: "joined",
    n: order.n,
    c: customerToken,
    title: `Pesanan ${order.n}: notifikasi pelanggan aktif`,
    body: "Ketuk Siap di layar kasir saat pesanan siap.",
    tag: `kasir-${order.n}`,
    silent: true,
  });
  return NextResponse.json({ ok: delivered }, { status: delivered ? 200 : 502 });
}
