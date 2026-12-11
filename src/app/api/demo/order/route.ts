import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, readDemoJson } from "@/server/demo-api";
import { subscriptionSchema } from "@/server/demo-push";
import { seal } from "@/server/demo-crypto";
import { normalizeOrderNumber } from "@/lib/order-number";

const schema = z.object({ number: z.string().max(20), cashier: subscriptionSchema });

/** Cashier creates an order: returns the sealed token that goes into the QR. */
export async function POST(req: Request) {
  const r = await readDemoJson(req);
  if ("error" in r) return r.error;
  const parsed = schema.safeParse(r.body);
  const number = parsed.success ? normalizeOrderNumber(parsed.data.number) : null;
  if (!parsed.success || !number) return bad();
  const token = seal({ n: number, c: parsed.data.cashier });
  return NextResponse.json({ number, path: `/demo/o/${token}` });
}
