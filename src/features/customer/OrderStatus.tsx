"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { TicketView } from "@/lib/order-status";
import { chromeIntentUrl, detectAlertMode, type AlertMode } from "@/lib/browser-support";
import { ring, unlockAudioOnFirstTap } from "./alerts";
import { registerServiceWorker, rememberTicketUrl, subscribe } from "./push-client";

type Props = { token: string; initial: TicketView; vapidPublicKey: string };
type Perm = NotificationPermission | "unsupported";

const POLL_VISIBLE_MS = 4000;
const POLL_HIDDEN_MS = 15000;

const noop = () => () => {};

function hasPushSupport() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function subscribePermission(onChange: () => void) {
  let status: PermissionStatus | null = null;
  navigator.permissions
    ?.query({ name: "notifications" })
    .then((s) => {
      status = s;
      s.onchange = onChange;
    })
    .catch(() => null);
  return () => {
    if (status) status.onchange = null;
  };
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function timeNow() {
  return new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export function OrderStatus({ token, initial, vapidPublicKey }: Props) {
  const [view, setView] = useState(initial);
  const [gone, setGone] = useState(false);
  // Browser facts, read on the client only (the server renders the default).
  const mode = useSyncExternalStore<AlertMode>(noop, () => detectAlertMode(navigator.userAgent, hasPushSupport()), () => "push");
  const perm = useSyncExternalStore<Perm>(
    subscribePermission,
    () => ("Notification" in window ? Notification.permission : "unsupported"),
    () => "default",
  );
  const browserOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fetchFailed, setFetchFailed] = useState(false);
  const online = browserOnline && !fetchFailed;
  const [updatedAt, setUpdatedAt] = useState(timeNow);
  const [readySeen, setReadySeen] = useState(initial.status !== "ready");
  const [collected, setCollected] = useState(false);
  const lastStatus = useRef(initial.status);

  useEffect(() => {
    unlockAudioOnFirstTap();
    if (hasPushSupport()) void registerServiceWorker().then(() => rememberTicketUrl(initial.ticketId));
  }, [initial.ticketId]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/t/${token}`, { cache: "no-store" });
      if (res.status === 404) {
        setGone(true);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const next: TicketView = await res.json();
      setView(next);
      setFetchFailed(false);
      setUpdatedAt(timeNow());
      if (next.status === "ready" && lastStatus.current !== "ready") {
        setReadySeen(false);
        ring();
      }
      lastStatus.current = next.status;
    } catch {
      setFetchFailed(true);
    }
  }, [token]);

  // Poll: fast while visible, slow in the background (push covers that case).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      await refresh();
      if (stopped) return;
      timer = setTimeout(loop, document.hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS);
    };
    timer = setTimeout(loop, POLL_VISIBLE_MS);
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void loop();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  async function enablePush() {
    setBusy(true);
    setProblem(null);
    try {
      const result = await Notification.requestPermission();
      setSheet(false);
      if (result !== "granted") return;
      const sub = await subscribe(vapidPublicKey);
      const res = await fetch(`/api/t/${token}/push`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error(String(res.status));
      await rememberTicketUrl(view.ticketId);
      setView((v) => ({ ...v, pushEnabled: true }));
      navigator.vibrate?.(150);
    } catch {
      setProblem("Notifikasi belum bisa diaktifkan. Coba lagi, atau biarkan halaman ini terbuka.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    await fetch(`/api/t/${token}/push`, { method: "DELETE" }).catch(() => null);
    setView((v) => ({ ...v, pushEnabled: false }));
    setBusy(false);
  }

  async function markCollected() {
    setCollected(true);
    await fetch(`/api/t/${token}/done`, { method: "POST" }).catch(() => null);
  }

  function recheckPermission() {
    if (Notification.permission === "granted") void enablePush();
    else setProblem("Notifikasi masih diblokir. Ikuti langkah di atas, lalu cek lagi.");
  }

  const closed = view.status === "picked_up" || view.status === "cancelled";
  if (gone || closed || collected) {
    return (
      <main className="screen" style={{ justifyContent: "center", textAlign: "center", alignItems: "center" }}>
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#0E7C6B" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </svg>
        <h1 className="display" style={{ margin: 0, fontSize: 28 }}>
          {view.status === "cancelled" ? "Pesanan ditutup" : "Selamat menikmati!"}
        </h1>
        <p style={{ margin: 0, color: "#3A403D" }}>
          Pesanan {view.number} dari {view.tenantName} sudah selesai.
        </p>
        <p className="note" style={{ textAlign: "left" }}>
          Link ini akan berhenti aktif dan data notifikasi kamu kami hapus.
        </p>
      </main>
    );
  }

  const ready = view.status === "ready";
  const where = view.counterLabel ? `Ambil di ${view.counterLabel}` : "Silakan ambil di konter";

  if (ready && !readySeen) {
    return (
      <main
        className="screen"
        style={{ background: "var(--amber)", maxWidth: "none", textAlign: "center", alignItems: "center", justifyContent: "center" }}
        aria-live="assertive"
      >
        <p style={{ margin: 0, fontWeight: 600, fontSize: 18 }}>{view.tenantName}</p>
        <p className="num" style={{ margin: 0, fontSize: "min(32vw, 140px)" }}>
          {view.number}
        </p>
        <p className="display" style={{ margin: 0, fontSize: 34 }}>
          SIAP DIAMBIL
        </p>
        <p style={{ margin: 0, fontSize: 20 }}>{where}</p>
        <div style={{ flex: 1 }} />
        <div style={{ width: "100%", maxWidth: 436, display: "flex", flexDirection: "column", gap: 8 }}>
          <button className="btn btn-dark" onClick={markCollected}>
            Sudah saya ambil
          </button>
          <button className="btn-link" style={{ color: "var(--ink)" }} onClick={() => setReadySeen(true)}>
            Tutup layar ini
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="screen" style={{ padding: 0, gap: 0 }}>
      {!online && (
        <div role="status" style={{ background: "var(--ink)", color: "#fff", padding: "10px 22px", fontSize: 14 }}>
          Tidak ada koneksi. Mencoba lagi… · Terakhir diperbarui {updatedAt}
        </div>
      )}
      <div className="screen" style={{ minHeight: 0, flex: 1, width: "100%", opacity: online ? 1 : 0.75 }}>
        <p style={{ margin: 0, fontWeight: 600, color: "var(--teal)" }}>
          {view.tenantName}
          {view.counterLabel ? ` · ${view.counterLabel}` : ""}
        </p>
        <div>
          <p style={{ margin: 0, color: "var(--mute)", fontSize: 15 }}>Nomor pesanan kamu</p>
          <p className="num" style={{ margin: 0, fontSize: 84 }}>
            {view.number}
          </p>
        </div>
        <Progress ready={ready} />
        <p style={{ margin: 0, fontSize: 24, fontWeight: 700 }} aria-live="polite">
          {ready ? `Siap! ${where}` : "Sedang disiapkan"}
        </p>

        {!ready && (
          <AlertPanel
            mode={mode}
            perm={perm}
            pushEnabled={view.pushEnabled}
            busy={busy}
            onAsk={() => setSheet(true)}
            onRecheck={recheckPermission}
            onDisable={disablePush}
          />
        )}
        {problem && (
          <p className="err" role="alert">
            {problem}
          </p>
        )}
        {ready && (
          <button className="btn btn-dark" style={{ marginTop: "auto" }} onClick={markCollected}>
            Sudah saya ambil
          </button>
        )}
      </div>

      {sheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ask-title"
          style={{ position: "fixed", inset: 0, background: "#0008", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div style={{ background: "#fff", borderRadius: "24px 24px 0 0", padding: "24px 22px 28px", width: "100%", maxWidth: 480, display: "flex", flexDirection: "column", gap: 14 }}>
            <p id="ask-title" className="display" style={{ margin: 0, fontSize: 24 }}>
              Mau dikabari saat pesanan {view.number} siap?
            </p>
            <p style={{ margin: 0, color: "#3A403D" }}>
              Setelah ini Chrome akan bertanya. Pilih <b>Izinkan</b>.
            </p>
            <p className="note">Kami cuma kirim notifikasi untuk pesanan ini. Setelah kamu ambil, otomatis berhenti.</p>
            <button className="btn" onClick={enablePush} disabled={busy} autoFocus>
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

function Progress({ ready }: { ready: boolean }) {
  const bar = (color: string) => <span style={{ height: 8, borderRadius: 9, background: color }} />;
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }} aria-hidden="true">
        {bar("var(--teal)")}
        {bar(ready ? "var(--amber)" : "var(--teal)")}
        {bar(ready ? "var(--amber)" : "var(--line)")}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", fontSize: 13, color: "var(--mute)", marginTop: 6 }}>
        <span>Diterima</span>
        <span>Disiapkan</span>
        <span>Siap</span>
      </div>
    </div>
  );
}

function AlertPanel(props: {
  mode: AlertMode;
  perm: Perm;
  pushEnabled: boolean;
  busy: boolean;
  onAsk: () => void;
  onRecheck: () => void;
  onDisable: () => void;
}) {
  const { mode, perm, pushEnabled, busy } = props;

  if (mode === "ios" || mode === "page-only") {
    return (
      <div style={{ background: "var(--amber-soft)", borderRadius: 16, padding: "14px 16px" }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>Biarkan halaman ini terbuka</p>
        <p style={{ margin: "6px 0 0", fontSize: 15 }}>
          {mode === "ios" ? "Di iPhone, notifikasi belum tersedia. " : "Browser ini belum mendukung notifikasi. "}
          Halaman ini akan bunyi saat pesanan siap. Atau dengarkan panggilan nomor kamu.
        </p>
      </div>
    );
  }

  if (mode === "in-app") {
    return (
      <>
        <p className="note">Supaya bisa dapat notifikasi, buka halaman ini di Chrome.</p>
        <a className="btn" href={typeof window === "undefined" ? "#" : chromeIntentUrl(window.location.href)}>
          Buka di Chrome
        </a>
      </>
    );
  }

  if (pushEnabled && perm === "granted") {
    return (
      <>
        <div style={{ background: "var(--teal-soft)", borderRadius: 16, padding: 16, display: "flex", gap: 12 }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0E7C6B" strokeWidth="2.6" aria-hidden="true" style={{ flex: "none" }}>
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>Notifikasi aktif</p>
            <p style={{ margin: "4px 0 0", fontSize: 15 }}>Silakan duduk. Boleh tutup halaman ini atau kunci HP, kami kabari saat siap.</p>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: "var(--mute)" }}>
          Notifikasi telat? Pastikan mode hemat baterai tidak membatasi Chrome.
        </p>
        <button className="btn-link" style={{ marginTop: "auto" }} onClick={props.onDisable} disabled={busy}>
          Matikan notifikasi
        </button>
      </>
    );
  }

  if (perm === "denied") {
    return (
      <>
        <div style={{ border: "2px solid var(--red)", borderRadius: 16, padding: "14px 16px" }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 17, color: "var(--red)" }}>Notifikasi diblokir</p>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20, fontSize: 15 }}>
            <li>Ketuk ikon di kiri alamat web di atas</li>
            <li>
              Pilih <b>Izin</b> lalu <b>Notifikasi</b>
            </li>
            <li>
              Pilih <b>Izinkan</b>
            </li>
          </ol>
        </div>
        <p className="note">Atau biarkan halaman ini terbuka. HP akan bunyi dan bergetar saat siap.</p>
        <button className="btn btn-ghost" style={{ marginTop: "auto" }} onClick={props.onRecheck}>
          Sudah saya ubah, cek lagi
        </button>
      </>
    );
  }

  return (
    <>
      <div style={{ flex: 1 }} />
      <button className="btn" onClick={props.onAsk} disabled={busy}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10 21a2 2 0 0 0 4 0" />
        </svg>
        Kabari saya saat siap
      </button>
      <p style={{ margin: 0, textAlign: "center", fontSize: 14, color: "var(--mute)" }}>Atau biarkan halaman ini terbuka.</p>
    </>
  );
}
