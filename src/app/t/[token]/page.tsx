import type { Metadata } from "next";
import { getTicketView } from "@/server/customer";
import { env } from "@/server/env";
import { OrderStatus } from "@/features/customer/OrderStatus";
import { InfoScreen } from "@/features/customer/InfoScreen";

export const metadata: Metadata = { title: "Status pesanan" };

export default async function TicketPage({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  const view = await getTicketView(token);
  if (!view) {
    return (
      <InfoScreen
        title="Link tidak aktif"
        body="Pesanan ini sudah selesai, atau link-nya salah. Scan lagi QR di konter kalau kamu punya pesanan baru."
      />
    );
  }
  return <OrderStatus token={token} initial={view} vapidPublicKey={env().NEXT_PUBLIC_VAPID_PUBLIC_KEY} />;
}
