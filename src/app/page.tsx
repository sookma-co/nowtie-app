import Link from "next/link";

export default function Home() {
  return (
    <main className="screen" style={{ justifyContent: "center", gap: 16 }}>
      <h1 className="display" style={{ margin: 0, fontSize: 40 }}>
        Nowtie
      </h1>
      <p style={{ margin: 0, fontSize: 18, color: "#3A403D" }}>
        Pelanggan scan QR di konter, lalu dapat notifikasi saat pesanannya siap. Tanpa aplikasi, tanpa daftar.
      </p>
      <p className="note">Punya pesanan? Scan QR yang ada di konter toko.</p>
      <Link className="btn btn-amber" href="/demo/kasir">
        Demo: buka layar kasir
      </Link>
      <Link className="btn btn-ghost" href="/demo">
        Demo satu HP
      </Link>
      <Link className="btn btn-ghost" href="/staff/login">
        Masuk sebagai staf toko
      </Link>
    </main>
  );
}
