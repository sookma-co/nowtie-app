import type { Metadata } from "next";
import { connection } from "next/server";
import { unseal } from "@/server/demo-crypto";
import { VAPID_PUBLIC } from "@/server/demo-push";
import { CustomerDemo } from "@/features/demo/CustomerDemo";
import { InfoScreen } from "@/features/customer/InfoScreen";

export const metadata: Metadata = { title: "Status pesanan (demo)" };

export default async function DemoOrderPage({ params }: PageProps<"/demo/o/[token]">) {
  await connection();
  const { token } = await params;
  const key = process.env[VAPID_PUBLIC];
  const order = key && process.env.VAPID_PRIVATE_KEY ? unseal<{ n: string }>(token) : null;
  if (!key || !order) {
    return <InfoScreen title="QR tidak aktif" body="QR ini sudah kedaluwarsa atau salah. Minta kasir membuat QR baru." />;
  }
  return <CustomerDemo token={token} number={order.n} vapidPublicKey={key} />;
}
