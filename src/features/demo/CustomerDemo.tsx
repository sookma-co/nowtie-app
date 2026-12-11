"use client";

import { useCallback, useState } from "react";
import { chromeIntentUrl } from "@/lib/browser-support";
import { ring } from "@/features/customer/alerts";
import { BlockedHelp, usePush, useSwMessages } from "./usePush";

export function CustomerDemo({ token, number, vapidPublicKey }: { token: string; number: string; vapidPublicKey: string }) {
  const push = usePush(vapidPublicKey);
  const [joined, setJoined] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useSwMessages(
    useCallback(
      (m) => {
        if (m.kind === "ready" && m.n === number) {
          setReady(true);
          ring();
        }
      },
      [number],
    ),
  );

  async function turnOn() {
    setProblem(null);
    const sub = push.sub ?? (await push.enable());
    setSheet(false);
    if (!sub) return;
    const res = await fetch("/api/demo/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, sub: sub.toJSON() }),
    }).catch(() => null);
    if (res?.ok) setJoined(true);
    else if (res?.status === 410) setProblem("QR ini sudah kedaluwarsa. Minta kasir buat QR baru.");
    else {
      const info = res ? await res.json().catch(() => ({})) : {};
      setProblem(
        info.reason === "cashier-gone"
          ? "HP kasir sudah tidak menerima notifikasi. Minta kasir buka ulang layar kasir dan buat QR baru."
          : `Belum tersambung ke kasir (${info.reason ?? "network"} ${info.status ?? ""}). Coba lagi.`,
      );
    }
  }

  if (ready) {
    return (
      <main className="screen" style={{ background: "var(--amber)", maxWidth: "none", textAlign: "center", alignItems: "center", justifyContent: "center" }}>
        <p style={{ margin: 0, fontWeight: 600, fontSize: 18 }}>Kopi Senja (demo)</p>
        <p className="num" style={{ margin: 0, fontSize: "min(32vw, 140px)" }}>
          {number}
        </p>
        <p className="display" style={{ margin: 0, fontSize: 34 }}>
          SIAP DIAMBIL
        </p>
        <p style={{ margin: 0, fontSize: 20 }}>Ambil di Konter 3</p>
      </main>
    );
  }

  return (
    <main className="screen">
      <p style={{ margin: 0, fontWeight: 600, color: "var(--teal)" }}>Kopi Senja · Konter 3 (demo)</p>
      <div>
        <p style={{ margin: 0, color: "var(--mute)", fontSize: 15 }}>Nomor pesanan kamu</p>
        <p className="num" style={{ margin: 0, fontSize: 84 }}>
          {number}
        </p>
      </div>
      <p style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Sedang disiapkan</p>

      {push.mode === "in-app" && (
        <a className="btn" href={chromeIntentUrl(window.location.href)}>
          Buka di Chrome
        </a>
      )}
      {push.mode === "ios" && <p className="note">Di iPhone, notifikasi belum tersedia. Dengarkan panggilan nomor kamu, ya.</p>}
      {push.mode === "push" && push.perm === "denied" && <BlockedHelp />}

      {push.mode === "push" && push.perm !== "denied" && !joined && (
        <>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => setSheet(true)} disabled={push.busy}>
            Kabari saya saat siap
          </button>
          <p style={{ margin: 0, textAlign: "center", fontSize: 14, color: "var(--mute)" }}>Tanpa aplikasi, tanpa daftar.</p>
        </>
      )}

      {joined && (
        <div style={{ background: "var(--teal-soft)", borderRadius: 16, padding: 16 }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>Notifikasi aktif</p>
          <p style={{ margin: "4px 0 0", fontSize: 15 }}>Silakan duduk. Boleh tutup halaman ini atau kunci HP, kami kabari saat siap.</p>
        </div>
      )}
      {problem && (
        <p className="err" role="alert">
          {problem}
        </p>
      )}

      {sheet && (
        <div role="dialog" aria-modal="true" aria-labelledby="ask" style={{ position: "fixed", inset: 0, background: "#0008", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <div style={{ background: "#fff", borderRadius: "24px 24px 0 0", padding: "24px 22px 28px", width: "100%", maxWidth: 480, display: "flex", flexDirection: "column", gap: 14 }}>
            <p id="ask" className="display" style={{ margin: 0, fontSize: 24 }}>
              Mau dikabari saat pesanan {number} siap?
            </p>
            <p style={{ margin: 0, color: "#3A403D" }}>
              Setelah ini Chrome akan bertanya. Pilih <b>Izinkan</b>.
            </p>
            <p className="note">Kami cuma kirim notifikasi untuk pesanan ini.</p>
            <button className="btn" onClick={() => void turnOn()} disabled={push.busy} autoFocus>
              Lanjut
            </button>
            <button className="btn btn-ghost" onClick={() => setSheet(false)}>
              Nanti saja
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
