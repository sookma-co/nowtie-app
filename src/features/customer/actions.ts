"use server";

import { redirect } from "next/navigation";
import { joinOrder } from "@/server/customer";

export type JoinState = { error?: string; number?: string };

const messages: Record<string, string> = {
  "invalid-number": "Nomor pesanan cuma boleh huruf dan angka, maksimal 8 karakter.",
  "store-not-found": "QR ini sudah tidak aktif. Tanya kasir, ya.",
  "too-many": "Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.",
  "order-full": "Nomor ini sudah dipakai terlalu banyak HP. Tanya kasir, ya.",
  closed: "Pesanan ini sudah selesai.",
  error: "Ada gangguan. Coba lagi sebentar lagi.",
};

export async function joinAction(code: string, _prev: JoinState, form: FormData): Promise<JoinState> {
  const number = String(form.get("number") ?? "").slice(0, 20);
  const result = await joinOrder(code, number);
  if (!result.ok) return { error: messages[result.reason], number };
  redirect(`/t/${result.token}`);
}
