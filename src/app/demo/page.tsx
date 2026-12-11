import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoFlow } from "@/features/demo/DemoFlow";
import { InfoScreen } from "@/features/customer/InfoScreen";
import { normalizeOrderNumber } from "@/lib/order-number";
import { VAPID_PUBLIC } from "@/server/demo-push";

export const metadata: Metadata = { title: "Demo" };

/** Try Nowtie on one phone, no database needed. */
export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  await connection(); // read settings per request, never at build time
  const { ready } = await searchParams;
  const key = process.env[VAPID_PUBLIC];
  if (!key || !process.env.VAPID_PRIVATE_KEY) {
    return <InfoScreen title="Demo belum siap" body="Kunci notifikasi (VAPID) belum diisi di Vercel." />;
  }
  const readyNumber = typeof ready === "string" ? normalizeOrderNumber(ready) : null;
  return <DemoFlow vapidPublicKey={key} readyNumber={readyNumber} />;
}
