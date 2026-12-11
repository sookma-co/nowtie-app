import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, readDemoJson } from "@/server/demo-api";
import { pushStatus, type Sub } from "@/server/demo-push";
import { unseal } from "@/server/demo-crypto";

const schema = z.object({ c: z.string().max(3000), kind: z.enum(["ready", "reminder"]) });

/** Cashier taps Siap: notify the customer's phone. */
export async function POST(req: Request) {
  const r = await readDemoJson(req);
  if ("error" in r) return r.error;
  const parsed = schema.safeParse(r.body);
  if (!parsed.success) return bad();
  const customer = unseal<{ n: string; s: Sub }>(parsed.data.c);
  if (!customer) return NextResponse.json({ error: "expired" }, { status: 410 });
  const n = customer.n;
  const status = await pushStatus(customer.s, {
    kind: "ready",
    n,
    title: parsed.data.kind === "ready" ? `Pesanan ${n} siap!` : `Pengingat: pesanan ${n} sudah siap`,
    body: "Kopi Senja (demo): ambil di Konter 3",
    tag: `order-${n}`,
    url: `/demo?ready=${n}`,
  });
  return NextResponse.json({ ok: status === 0, status }, { status: status === 0 ? 200 : 502 });
}
