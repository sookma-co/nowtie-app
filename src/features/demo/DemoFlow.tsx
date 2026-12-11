"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { detectAlertMode, chromeIntentUrl } from "@/lib/browser-support";
import { normalizeOrderNumber } from "@/lib/order-number";
import { ring, unlockAudioOnFirstTap } from "@/features/customer/alerts";
import { registerServiceWorker, subscribe } from "@/features/customer/push-client";

type Step = "number" | "status" | "ready";
const noop = () => () => {};
const DELAY_S = 10;

export function DemoFlow({ vapidPublicKey, readyNumber }: { vapidPublicKey: string; readyNumber: string | null }) {
  const [step, setStep] = useState<Step>(readyNumber ? "ready" : "number");
  const [number, setNumber] = useState(readyNumber ?? "123");
  const [input, setInput] = useState("123");
  const [inputError, setInputError] = useState<string | null>(null);
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  const mode = useSyncExternalStore(
    noop,
    () =>
      detectAlertMode(navigator.userAgent, "serviceWorker" in navigator && "PushManager" in window && "Notification" in window),
    () => "push" as const,
  );
  const perm = useSyncExternalStore(
    noop,
    () => ("Notification" in window ? Notification.permission : "denied"),
    () => "default" as NotificationPermission,
  );

  useEffect(() => {
    unlockAudioOnFirstTap();
    void registerServiceWorker();
  }, []);

  // Countdown after "Siap" is pressed; if the page is still open, ring here too.
  useEffect(() => {
    if (countdown === null) return;
    const t = setTimeout(() => {
      if (countdown > 1) return setCountdown(countdown - 1);
      setCountdown(null);
      if (!document.hidden) {
        ring();
        setStep("ready");
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  function start(e: React.FormEvent) {
    e.preventDefault();
    const n = normalizeOrderNumber(input);
    if (!n) return setInputError("Nomor cuma boleh huruf dan angka, maksimal 8 karakter.");
    setNumber(n);
    setInputError(null);
    setStep("status");
  }

  async function enable() {
    setBusy(true);
    setProblem(null);
    try {
      const result = await Notification.requestPermission();
      setSheet(false);
      if (result !== "granted") return;
      setSub(await subscribe(vapidPublicKey));
      navigator.vibrate?.(150);
    } catch {
      setProblem("Notifikasi belum bisa diaktifkan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function simulateReady() {
    if (!sub) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/demo/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number, subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setCountdown(DELAY_S);
    } catch {
      setProblem("Gagal mengirim. Coba lagi sebentar lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "ready") {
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
        <div style={{ flex: 1 }} />
        <a className="btn btn-dark" style={{ maxWidth: 436 }} href="/demo">
          Coba lagi
        </a>
      </main>
    );
  }

  if (step === "number") {
    return (
      <main className="screen">
        <p style={{ margin: 0, fontWeight: 600, color: "var(--teal)" }}>Kopi Senja · Konter 3 (demo)</p>
        <h1 className="display" style={{ margin: 0, fontSize: 30, lineHeight: 1.15 }}>
          Mau dikabari saat pesananmu siap?
        </h1>
        <p style={{ margin: 0, color: "var(--mute)" }}>Tanpa aplikasi, tanpa daftar. Cukup masukkan nomor pesanan.</p>
        <form onSubmit={start} className="flex flex-col gap-3">
          <label className="label" htmlFor="n">
            Nomor pesanan di struk kamu
          </label>
          <input
            id="n"
            className="field num"
            style={{ fontSize: 40, minHeight: 72, textAlign: "center" }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={12}
          />
          {inputError && (
            <p className="err" role="alert">
              {inputError}
            </p>
          )}
          <button className="btn">Lanjut</button>
        </form>
        <p className="note" style={{ marginTop: "auto" }}>
          Ini mode demo: satu HP berperan sebagai pelanggan dan kasir.
        </p>
      </main>
    );
  }

  const pushOn = sub !== null && perm === "granted";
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

      {mode === "in-app" && (
        <a className="btn" href={chromeIntentUrl(window.location.href)}>
          Buka di Chrome
        </a>
      )}
      {mode === "ios" && <p className="note">Di iPhone, notifikasi belum tersedia. Coba di HP Android dengan Chrome.</p>}

      {mode === "push" && perm === "denied" && (
        <div style={{ border: "2px solid var(--red)", borderRadius: 16, padding: "14px 16px" }}>
          <p style={{ margin: 0, fontWeight: 700, color: "var(--red)" }}>Notifikasi diblokir</p>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20, fontSize: 15 }}>
            <li>Ketuk ikon di kiri alamat web di atas</li>
            <li>
              Pilih <b>Izin</b> lalu <b>Notifikasi</b>, lalu <b>Izinkan</b>
            </li>
            <li>Muat ulang halaman ini</li>
          </ol>
        </div>
      )}

      {mode === "push" && perm !== "denied" && !pushOn && (
        <>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => setSheet(true)} disabled={busy}>
            Kabari saya saat siap
          </button>
        </>
      )}

      {pushOn && (
        <>
          <div style={{ background: "var(--teal-soft)", borderRadius: 16, padding: 16 }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>Notifikasi aktif</p>
            <p style={{ margin: "4px 0 0", fontSize: 15 }}>Sekarang coba peran kasir di bawah ini.</p>
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ border: "1px dashed #CBD2CF", borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ margin: 0, fontSize: 14, color: "var(--mute)", fontWeight: 600 }}>SIMULASI KASIR</p>
            {countdown === null ? (
              <button className="btn btn-amber" onClick={simulateReady} disabled={busy}>
                Tandai {number} siap (notif dalam {DELAY_S} detik)
              </button>
            ) : (
              <p style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                Kunci HP sekarang! Notifikasi masuk dalam {countdown} detik…
              </p>
            )}
          </div>
        </>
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
            <button className="btn" onClick={enable} disabled={busy} autoFocus>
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
