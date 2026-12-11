"use client";

export default function StaffError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="screen" style={{ justifyContent: "center", gap: 16 }}>
      <h1 className="display" style={{ margin: 0, fontSize: 28 }}>
        Ada gangguan
      </h1>
      <p style={{ margin: 0, color: "#3A403D" }}>Halaman staf belum bisa dimuat. Coba lagi sebentar lagi.</p>
      <p className="note">
        Untuk pemilik: buka <b>/api/health</b> untuk cek pengaturan.
        {error.digest ? ` Kode: ${error.digest}` : ""}
      </p>
      <button className="btn" onClick={reset}>
        Coba lagi
      </button>
      <a className="btn btn-ghost" href="/staff/login">
        Ke halaman masuk
      </a>
    </main>
  );
}
