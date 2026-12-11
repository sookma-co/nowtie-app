"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/server/staff";
import { userDb } from "@/server/supabase/user";
import { processDueJobs } from "@/server/push";
import { normalizeOrderNumber } from "@/lib/order-number";
import { loadOpenOrders } from "./board-data";
import type { BoardOrder } from "./types";

/**
 * Staff mutations. Every action re-checks the session (requireStaff) and runs
 * as the signed-in user, so database RLS also enforces the store boundary.
 */

const id = z.string().uuid();
type Result = { ok: true } | { ok: false; error: string };

/** Send queued pushes once the 6-second undo window has passed. */
function flushPushesAfterUndoWindow() {
  after(async () => {
    await new Promise((r) => setTimeout(r, 6500));
    try {
      await processDueJobs();
    } catch (e) {
      console.error("push flush failed", (e as Error).message);
    }
  });
}

async function setStatus(orderId: string, from: string[], to: string): Promise<Result> {
  if (!id.safeParse(orderId).success) return { ok: false, error: "Pesanan tidak dikenal." };
  const staff = await requireStaff();
  const db = await userDb();
  const { data, error } = await db
    .from("orders")
    .update({ status: to })
    .eq("id", orderId)
    .eq("tenant_id", staff.tenant.id)
    .in("status", from)
    .select("id");
  if (error) return { ok: false, error: "Gagal menyimpan. Coba lagi." };
  if (!data?.length) return { ok: false, error: "Pesanan sudah berubah. Daftar dimuat ulang." };
  return { ok: true };
}

export async function markReady(orderId: string): Promise<Result> {
  const r = await setStatus(orderId, ["preparing"], "ready");
  if (r.ok) flushPushesAfterUndoWindow();
  return r;
}

export async function undoReady(orderId: string): Promise<Result> {
  return setStatus(orderId, ["ready"], "preparing");
}

export async function markPickedUp(orderId: string): Promise<Result> {
  return setStatus(orderId, ["ready", "preparing"], "picked_up");
}

export async function cancelOrder(orderId: string): Promise<Result> {
  return setStatus(orderId, ["ready", "preparing"], "cancelled");
}

export async function sendReminder(orderId: string): Promise<Result> {
  if (!id.safeParse(orderId).success) return { ok: false, error: "Pesanan tidak dikenal." };
  await requireStaff();
  const db = await userDb();
  const { error } = await db.rpc("send_reminder", { p_order: orderId });
  if (error) return { ok: false, error: "Pengingat tidak bisa dikirim (maksimal 3 kali)." };
  after(async () => {
    try {
      await processDueJobs();
    } catch (e) {
      console.error("push flush failed", (e as Error).message);
    }
  });
  return { ok: true };
}

export async function addOrder(rawNumber: string): Promise<Result> {
  const number = normalizeOrderNumber(String(rawNumber ?? ""));
  if (!number) return { ok: false, error: "Nomor cuma boleh huruf dan angka, maksimal 8 karakter." };
  const staff = await requireStaff();
  const db = await userDb();
  const { error } = await db.from("orders").insert({ tenant_id: staff.tenant.id, number, created_by: "staff" });
  if (error?.code === "23505") return { ok: false, error: `Nomor ${number} sudah ada di daftar.` };
  if (error) return { ok: false, error: "Gagal menyimpan. Coba lagi." };
  return { ok: true };
}

export async function refreshBoard(): Promise<BoardOrder[]> {
  const staff = await requireStaff();
  return loadOpenOrders(staff.tenant.id);
}

export type LoginState = { error?: string; email?: string };

const loginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(8).max(200) });

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  const email = String(form.get("email") ?? "");
  if (!parsed.success) return { error: "Email atau kata sandi salah.", email };
  const db = await userDb();
  const { error } = await db.auth.signInWithPassword(parsed.data);
  // Same message for every failure, so it never reveals which emails exist.
  if (error) return { error: "Email atau kata sandi salah.", email };
  redirect("/staff");
}

export async function signOut() {
  const db = await userDb();
  await db.auth.signOut();
  redirect("/staff/login");
}

/** Owner only (checked again in the database): makes old printed posters stop working. */
export async function rotatePoster(): Promise<void> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return;
  const db = await userDb();
  const { error } = await db.rpc("rotate_poster_code", { p_tenant: staff.tenant.id });
  if (error) throw new Error("rotate failed");
  redirect("/staff/poster?rotated=1");
}
