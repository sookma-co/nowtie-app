import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { requireStaff } from "@/server/staff";
import { env } from "@/server/env";
import { PrintButton } from "@/features/staff/PrintButton";
import { rotatePoster } from "@/features/staff/actions";

export const metadata: Metadata = { title: "QR poster" };

export default async function PosterPage({ searchParams }: PageProps<"/staff/poster">) {
  const staff = await requireStaff();
  const { rotated } = await searchParams;
  const url = `${env().APP_URL}/s/${staff.tenant.posterCode}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 18, background: "#fff", minHeight: "100dvh" }}>
      <p style={{ margin: 0, fontWeight: 600, color: "var(--teal)", fontSize: 22 }}>{staff.tenant.name}</p>
      <h1 className="display" style={{ margin: 0, fontSize: 40, lineHeight: 1.1 }}>
        Mau dikabari saat pesananmu siap?
      </h1>
      <div style={{ width: "min(80vw, 380px)" }} dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR code Nowtie" role="img" />
      <ol style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 20, display: "grid", gap: 6 }}>
        <li>1. Scan QR ini dengan kamera HP</li>
        <li>2. Masukkan nomor di struk kamu</li>
        <li>3. Ketuk &ldquo;Kabari saya&rdquo;, lalu duduk santai</li>
      </ol>
      <p style={{ margin: 0, color: "var(--mute)" }}>Tanpa aplikasi, tanpa daftar · Nowtie</p>
      <div className="no-print" style={{ display: "flex", gap: 10, width: "100%", maxWidth: 420 }}>
        <PrintButton />
        <Link href="/staff" className="btn btn-ghost">
          Kembali
        </Link>
      </div>
      <p className="no-print" style={{ margin: 0, fontSize: 13, color: "var(--mute)", wordBreak: "break-all" }}>{url}</p>
      {rotated && (
        <p className="no-print note" role="status">
          QR baru sudah dibuat. Cetak ulang poster ini; poster lama tidak berlaku lagi.
        </p>
      )}
      {staff.role === "owner" && (
        <form action={rotatePoster} className="no-print">
          <button className="btn-link">Ganti QR (poster lama jadi tidak berlaku)</button>
        </form>
      )}
    </main>
  );
}
