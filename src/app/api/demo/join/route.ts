import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, readDemoJson } from "@/server/demo-api";
import { pushStatus, subscriptionSchema, type Sub } from "@/server/demo-push";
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
  const status = await pushStatus(order.c, {
    kind: "joined",
    n: order.n,
    c: customerToken,
    title: `Pesanan ${order.n}: notifikasi pelanggan aktif`,
    body: "Ketuk Siap di layar kasir saat pesanan siap.",
    tag: `kasir-${order.n}`,
    silent: true,
  });
  if (status === 0) return NextResponse.json({ ok: true });
  // 404/410: the cashier phone's notification permission or data was reset.
  const reason = status === 404 || status === 410 ? "cashier-gone" : status === 403 ? "key-mismatch" : "push-failed";
  return NextResponse.json({ ok: false, reason, status }, { status: 502 });
}
