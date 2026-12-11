import "server-only";
import { userDb } from "@/server/supabase/user";
import type { BoardOrder } from "./types";

/** Open orders for the board. RLS limits this to the staff member's store. */
export async function loadOpenOrders(tenantId: string): Promise<BoardOrder[]> {
  const db = await userDb();
  const { data: orders, error } = await db
    .from("orders")
    .select("id, number, status, created_at, ready_at, reminders")
    .eq("tenant_id", tenantId)
    .in("status", ["preparing", "ready"])
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw new Error(error.message);
  const ids = (orders ?? []).map((o) => o.id);
  const reach = new Map<string, { push_count: number; ticket_count: number }>();
  if (ids.length) {
    const { data } = await db.from("order_reach").select("order_id, push_count, ticket_count").in("order_id", ids);
    for (const r of data ?? []) reach.set(r.order_id, r);
  }
  return (orders ?? []).map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    createdAt: o.created_at,
    readyAt: o.ready_at,
    reminders: o.reminders,
    pushCount: reach.get(o.id)?.push_count ?? 0,
    ticketCount: reach.get(o.id)?.ticket_count ?? 0,
  }));
}
