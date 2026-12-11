import type { Metadata } from "next";
import { findStoreByPoster } from "@/server/customer";
import { JoinForm } from "@/features/customer/JoinForm";
import { InfoScreen } from "@/features/customer/InfoScreen";

export const metadata: Metadata = { title: "Masukkan nomor pesanan" };

export default async function StorePosterPage({ params }: PageProps<"/s/[code]">) {
  const { code } = await params;
  const store = await findStoreByPoster(code);
  if (!store) {
    return <InfoScreen title="QR tidak aktif" body="QR ini sudah tidak dipakai. Tanya kasir untuk QR yang baru, ya." />;
  }
  return (
    <main className="screen">
      <p style={{ margin: 0, fontWeight: 600, color: "var(--teal)" }}>
        {store.name}
        {store.counterLabel ? ` · ${store.counterLabel}` : ""}
      </p>
      <h1 className="display" style={{ margin: 0, fontSize: 30, lineHeight: 1.15 }}>
        Mau dikabari saat pesananmu siap?
      </h1>
      <p style={{ margin: 0, color: "var(--mute)" }}>Tanpa aplikasi, tanpa daftar. Cukup masukkan nomor pesanan.</p>
      <JoinForm code={code} />
      <p className="note" style={{ marginTop: "auto" }}>
        Kami tidak minta nama atau nomor HP. Data notifikasi dihapus setelah pesanan selesai.
      </p>
    </main>
  );
}
