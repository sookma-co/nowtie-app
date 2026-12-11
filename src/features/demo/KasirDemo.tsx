"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { normalizeOrderNumber } from "@/lib/order-number";
import { BlockedHelp, usePush, useSwMessages } from "./usePush";

type Order = { n: string; path: string; status: "waiting" | "joined" | "ready"; c?: string; at: number };
const STORE = "nowtie-demo-kasir";

function loadOrders(): Order[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

async function readInbox(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const cache = await caches.open("nowtie-kasir-inbox");
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      const item = res ? await res.json() : null;
      if (item?.n && item?.c) out[item.n] = item.c;
    }
  } catch {
    /* no cache support */
  }
  return out;
}

async function clearInbox(n: string) {
  try {
    const cache = await caches.open("nowtie-kasir-inbox");
    await cache.delete("/__inbox/" + n);
  } catch {
    /* ignore */
  }
}

export function KasirDemo({ vapidPublicKey }: { vapidPublicKey: string }) {
  const push = usePush(vapidPublicKey);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [qr, setQr] = useState<string>("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = (next: Order[]) => {
    setOrders(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  // Pick up customers who turned on notifications (delivered by push to this phone).
  const syncInbox = useCallback(async () => {
    const inbox = await readInbox();
    setOrders((prev) => {
      const next = prev.map((o) => (inbox[o.n] && o.status === "waiting" ? { ...o, status: "joined" as const, c: inbox[o.n] } : o));
      localStorage.setItem(STORE, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setOrders(loadOrders());
      setLoaded(true);
      void syncInbox();
    }, 0);
    const onVisible = () => !document.hidden && void syncInbox();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [syncInbox]);

  useSwMessages(
    useCallback(
      (m) => {
        if (m.kind === "joined") {
          void syncInbox();
          if (m.n) setMsg(`Pesanan ${m.n}: pelanggan sudah aktifkan notifikasi.`);
        }
      },
      [syncInbox],
    ),
  );

  // Draw the QR for the order on screen.
  useEffect(() => {
    const o = orders.find((x) => x.n === shown);
    if (!o) return;
    void QRCode.toString(location.origin + o.path, { type: "svg", margin: 1, errorCorrectionLevel: "L" }).then(setQr);
  }, [shown, orders]);

  async function createOrder(e: React.FormEvent) {
    e.preventDefault();
    const n = normalizeOrderNumber(input);
    if (!n) return setMsg("Nomor cuma boleh huruf dan angka, maksimal 8 karakter.");
    if (!push.sub) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/demo/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number: n, cashier: push.sub.toJSON() }),
      });
      if (!res.ok) throw new Error();
      const { path } = await res.json();
      await clearInbox(n);
      save([{ n, path, status: "waiting", at: Date.now() }, ...orders.filter((o) => o.n !== n)]);
      setShown(n);
      setInput("");
    } catch {
      setMsg("Gagal membuat pesanan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function notify(o: Order, kind: "ready" | "reminder") {
    if (!o.c) {
      save(orders.map((x) => (x.n === o.n ? { ...x, status: "ready" } : x)));
      setMsg(`Pelanggan ${o.n} belum aktifkan notifikasi. Panggil nomornya, ya.`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/demo/ready", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ c: o.c, kind }),
      });
      if (!res.ok) throw new Error();
      save(orders.map((x) => (x.n === o.n ? { ...x, status: "ready" } : x)));
      setMsg(kind === "ready" ? `${o.n} siap. Notifikasi terkirim.` : `Pengingat untuk ${o.n} terkirim.`);
      if (shown === o.n) setShown(null);
    } catch {
      setMsg("Notifikasi gagal terkirim. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function done(o: Order) {
    void clearInbox(o.n);
    save(orders.filter((x) => x.n !== o.n));
    if (shown === o.n) setShown(null);
  }

  const header = (
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
      <b style={{ fontSize: 18 }}>Kopi Senja · Kasir</b>
      <span style={{ fontSize: 13, color: "var(--mute)" }}>Demo</span>
    </header>
  );

  if (!loaded) return <main className="screen">{header}</main>;

  if (!push.sub) {
    return (
      <main className="screen">
        {header}
        <h1 className="display" style={{ margin: 0, fontSize: 26 }}>
          Siapkan HP kasir
        </h1>
        <p style={{ margin: 0, color: "#3A403D" }}>
          HP kasir perlu izin notifikasi supaya tahu saat pelanggan sudah scan QR dan siap dikabari.
        </p>
        {push.mode !== "push" ? (
          <p className="note">Buka halaman ini di Chrome di HP Android.</p>
        ) : push.perm === "denied" ? (
          <BlockedHelp />
        ) : (
          <button className="btn" onClick={() => void push.enable()} disabled={push.busy} style={{ marginTop: "auto" }}>
            Aktifkan notifikasi kasir
          </button>
        )}
      </main>
    );
  }

  const current = orders.find((o) => o.n === shown);
  return (
    <main className="screen" style={{ gap: 12 }}>
      {header}

      {current ? (
        <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
          <p style={{ margin: 0, color: "var(--mute)" }}>Pesanan</p>
          <p className="num" style={{ margin: 0, fontSize: 56 }}>
            {current.n}
          </p>
          <div style={{ width: "min(78vw, 320px)", background: "#fff", borderRadius: 12 }} dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR pesanan ${current.n}`} />
          <p style={{ margin: 0, fontWeight: 600 }}>Minta pelanggan scan QR ini</p>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: current.status === "joined" ? "var(--teal)" : "var(--mute)" }}>
            {current.status === "joined" ? "Sudah discan · notif aktif" : "Menunggu pelanggan…"}
          </p>
          <button className="btn btn-ghost" onClick={() => setShown(null)}>
            Selesai, kembali ke daftar
          </button>
        </section>
      ) : (
        <form onSubmit={createOrder} style={{ display: "flex", gap: 8 }}>
          <label htmlFor="num" className="sr-only">
            Nomor pesanan
          </label>
          <input id="num" className="field num" style={{ fontSize: 24 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Nomor pesanan" autoCapitalize="characters" autoComplete="off" maxLength={12} />
          <button className="btn" style={{ width: "auto", whiteSpace: "nowrap" }} disabled={busy}>
            Buat QR
          </button>
        </form>
      )}

      {msg && (
        <p role="status" style={{ margin: 0, background: "var(--ink)", color: "#fff", borderRadius: 12, padding: "10px 14px", fontSize: 15 }}>
          {msg}
        </p>
      )}

      {!current && (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {orders.length === 0 && (
            <p style={{ color: "var(--mute)", border: "1px dashed var(--line)", borderRadius: 12, padding: 16, textAlign: "center", margin: 0 }}>
              Belum ada pesanan. Ketik nomor pesanan, lalu Buat QR.
            </p>
          )}
          {orders.map((o) => (
            <article key={o.n} style={{ border: "1px solid var(--line)", borderRadius: 16, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10, background: o.status === "ready" ? "var(--amber-soft)" : "var(--card)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="num" style={{ fontSize: 34 }}>
                  {o.n}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, padding: "3px 10px", borderRadius: 99, background: o.c ? "var(--teal-soft)" : "#FBE3E1", color: o.c ? "#0B5E51" : "#8C1D17" }}>
                  {o.c ? "Notif aktif" : "Belum scan"}
                </span>
              </div>
              {o.status !== "ready" ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 8 }}>
                  <button className="btn btn-ghost" style={{ fontSize: 15 }} onClick={() => setShown(o.n)}>
                    Tampilkan QR
                  </button>
                  <button className="btn btn-amber" onClick={() => void notify(o, "ready")} disabled={busy}>
                    Siap
                  </button>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: o.c ? "repeat(2, minmax(0,1fr))" : "1fr", gap: 8 }}>
                  {o.c && (
                    <button className="btn btn-ghost" style={{ fontSize: 15 }} onClick={() => void notify(o, "reminder")} disabled={busy}>
                      Ingatkan lagi
                    </button>
                  )}
                  <button className="btn btn-ghost" style={{ fontSize: 15 }} onClick={() => done(o)}>
                    Sudah diambil
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
