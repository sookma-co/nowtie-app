import "server-only";
import { z } from "zod";
import { adminDb } from "@/server/supabase/admin";
import { hashToken, isWellFormedToken, newTicketToken } from "@/server/tokens";
import { normalizeOrderNumber } from "@/lib/order-number";
import { isOpen, type OrderStatus, type TicketView } from "@/lib/order-status";
import { clientIpKey, hit } from "@/server/rate-limit";

/**
 * Everything an anonymous customer can do. Access is proven by holding either
 * the store's poster code (to join) or a ticket token (to see one order).
 */

export type Store = { id: string; name: string; counterLabel: string };

const posterCode = z.string().regex(/^[a-f0-9]{24}$/);

export async function findStoreByPoster(code: string): Promise<Store | null> {
  if (!posterCode.safeParse(code).success) return null;
  const { data } = await adminDb()
    .from("tenants")
    .select("id, name, counter_label")
    .eq("poster_code", code)
    .eq("is_active", true)
    .maybeSingle();
  return data ? { id: data.id, name: data.name, counterLabel: data.counter_label } : null;
}

export type JoinResult =
  | { ok: true; token: string }
  | { ok: false; reason: "invalid-number" | "store-not-found" | "too-many" | "order-full" | "closed" | "error" };

const MAX_TICKETS_PER_ORDER = 10;

export async function joinOrder(code: string, rawNumber: string): Promise<JoinResult> {
  const number = normalizeOrderNumber(rawNumber);
  if (!number) return { ok: false, reason: "invalid-number" };

  const ip = await clientIpKey();
  if (!(await hit(`join:ip:${ip}`, 20, 600))) return { ok: false, reason: "too-many" };

  const store = await findStoreByPoster(code);
  if (!store) return { ok: false, reason: "store-not-found" };
  if (!(await hit(`join:store:${store.id}`, 600, 600))) return { ok: false, reason: "too-many" };

  const db = adminDb();
  const orderId = await findOrCreateOpenOrder(store.id, number);
  if (!orderId) return { ok: false, reason: "error" };

  const { count } = await db
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("order_id", orderId);
  if ((count ?? 0) >= MAX_TICKETS_PER_ORDER) return { ok: false, reason: "order-full" };

  const token = newTicketToken();
  const { error } = await db.from("tickets").insert({ order_id: orderId, token_hash: hashToken(token) });
  if (error) {
    console.error("ticket insert failed", error.message);
    return { ok: false, reason: "error" };
  }
  return { ok: true, token };
}

async function findOrCreateOpenOrder(tenantId: string, number: string): Promise<string | null> {
  const db = adminDb();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: existing } = await db
      .from("orders")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("number", number)
      .in("status", ["preparing", "ready"])
      .maybeSingle();
    if (existing) return existing.id;

    const { data: created, error } = await db
      .from("orders")
      .insert({ tenant_id: tenantId, number, created_by: "customer" })
      .select("id")
      .single();
    if (created) return created.id;
    // 23505 = someone else opened the same number at the same moment: read it again.
    if (error?.code !== "23505") {
      console.error("order insert failed", error?.message);
      return null;
    }
  }
  return null;
}

type TicketRow = {
  id: string;
  push_endpoint: string | null;
  orders: {
    number: string;
    status: OrderStatus;
    expires_at: string;
    closed_at: string | null;
    tenants: { name: string; counter_label: string };
  };
};

async function loadTicket(token: string): Promise<TicketRow | null> {
  if (!isWellFormedToken(token)) return null;
  const { data } = await adminDb()
    .from("tickets")
    .select("id, push_endpoint, orders!inner(number, status, expires_at, closed_at, tenants!inner(name, counter_label))")
    .eq("token_hash", hashToken(token))
    .maybeSingle<TicketRow>();
  if (!data) return null;
  if (new Date(data.orders.expires_at).getTime() < Date.now()) return null;
  return data;
}

export async function getTicketView(token: string): Promise<TicketView | null> {
  const t = await loadTicket(token);
  if (!t) return null;
  return {
    ticketId: t.id,
    tenantName: t.orders.tenants.name,
    counterLabel: t.orders.tenants.counter_label,
    number: t.orders.number,
    status: t.orders.status,
    pushEnabled: Boolean(t.push_endpoint),
  };
}

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(1000)
    .refine((u) => u.startsWith("https://"), "endpoint must be https"),
  keys: z.object({
    p256dh: z.string().min(20).max(200),
    auth: z.string().min(8).max(100),
  }),
});

export async function savePushSubscription(token: string, sub: unknown): Promise<"ok" | "not-found" | "invalid" | "closed" | "too-many"> {
  const parsed = pushSubscriptionSchema.safeParse(sub);
  if (!parsed.success) return "invalid";
  if (!(await hit(`push:ip:${await clientIpKey()}`, 30, 600))) return "too-many";
  const t = await loadTicket(token);
  if (!t) return "not-found";
  if (!isOpen(t.orders.status)) return "closed";
  const { error } = await adminDb()
    .from("tickets")
    .update({
      push_endpoint: parsed.data.endpoint,
      push_p256dh: parsed.data.keys.p256dh,
      push_auth: parsed.data.keys.auth,
      push_enabled_at: new Date().toISOString(),
    })
    .eq("id", t.id);
  return error ? "invalid" : "ok";
}

export async function removePushSubscription(token: string): Promise<boolean> {
  const t = await loadTicket(token);
  if (!t) return false;
  await adminDb()
    .from("tickets")
    .update({ push_endpoint: null, push_p256dh: null, push_auth: null, push_enabled_at: null })
    .eq("id", t.id);
  return true;
}

/** Customer taps "Sudah saya ambil": stop their notifications. Staff still close the order. */
export async function customerDone(token: string): Promise<boolean> {
  return removePushSubscription(token);
}
