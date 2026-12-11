import type { Metadata } from "next";
import { connection } from "next/server";
import { VAPID_PUBLIC } from "@/server/demo-push";
import { KasirDemo } from "@/features/demo/KasirDemo";
import { InfoScreen } from "@/features/customer/InfoScreen";

export const metadata: Metadata = { title: "Kasir (demo)" };

export default async function KasirDemoPage() {
  await connection();
  const key = process.env[VAPID_PUBLIC];
  if (!key || !process.env.VAPID_PRIVATE_KEY) {
    return <InfoScreen title="Demo belum siap" body="Kunci notifikasi (VAPID) belum diisi di Vercel." />;
  }
  return <KasirDemo vapidPublicKey={key} />;
}
