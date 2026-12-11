"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createBrowserClient } from "@supabase/ssr";
import type { BoardOrder } from "./types";
import { addOrder, cancelOrder, markPickedUp, markReady, refreshBoard, sendReminder, undoReady } from "./actions";

type Props = {
  tenantId: string;
  tenantName: string;
  initial: BoardOrder[];
  supabaseUrl: string;
  supabaseKey: string;
};

const UNDO_MS = 5000;
const REMIND_AFTER_MS = 5 * 60 * 1000;

function minutesSince(iso: string, now: number) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  return m < 1 ? "baru saja" : `${m} mnt`;
}

export function Board({ tenantId, tenantName, initial, supabaseUrl, supabaseKey }: Props) {
  const [orders, setOrders] = useState(initial);
  const [tab, setTab] = useState<"preparing" | "ready">("preparing");
  const [live, setLive] = useState(true);
  const [toast, setToast] = useState<{ text: string; undoId?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [, startTransition] = useTransition();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    try {
      setOrders(await refreshBoard());
      setLive(true);
    } catch {
      setLive(false);
    }
  }, []);

  // Live updates: any change to this store's orders triggers a fresh, RLS-checked load.
  useEffect(() => {
    const supabase = createBrowserClient(supabaseUrl, supabaseKey);
    let pending: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`board-${tenantId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `tenant_id=eq.${tenantId}` }, () => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(reload, 250);
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    // Safety net + fresh "who has push on" counts.
    const poll = setInterval(reload, 15000);
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      if (pending) clearTimeout(pending);
      void supabase.removeChannel(channel);
    };
  }, [tenantId, supabaseUrl, supabaseKey, reload]);

  // Keep the screen awake while the board is open.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen");
      } catch {
        /* not supported or denied */
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);

  function showToast(text: string, undoId?: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ text, undoId });
    toastTimer.current = setTimeout(() => setToast(null), undoId ? UNDO_MS : 3000);
  }

  function run(action: () => Promise<{ ok: boolean; error?: string }>, optimistic?: (o: BoardOrder[]) => BoardOrder[], done?: () => void) {
    setError(null);
    if (optimistic) setOrders(optimistic);
    startTransition(async () => {
      const r = await action();
      if (!r.ok) setError(r.error ?? "Gagal.");
      else done?.();
      await reload();
    });
  }

  const setLocal = (id: string, status: BoardOrder["status"]) => (list: BoardOrder[]) =>
    list.map((o) => (o.id === id ? { ...o, status, readyAt: status === "ready" ? new Date().toISOString() : o.readyAt } : o));

  const preparing = useMemo(() => orders.filter((o) => o.status === "preparing"), [orders]);
  const ready = useMemo(() => orders.filter((o) => o.status === "ready"), [orders]);
  const list = tab === "preparing" ? preparing : ready;

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", minHeight: "100dvh", display: "flex", flexDirection: "column", background: "var(--card)" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px 12px", borderBottom: "1px solid var(--line)", gap: 12 }}>
        <b style={{ fontSize: 18 }}>{tenantName}</b>
        <span role="status" style={{ fontSize: 13, color: live ? "var(--teal)" : "var(--red)", display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ width: 8, height: 8, borderRadius: 9, background: live ? "var(--teal)" : "var(--red)" }} />
          {live ? "Online" : "Koneksi terputus"}
        </span>
      </header>

      <div role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 4, background: "#EEF1F0", borderRadius: 12, padding: 4, margin: "12px 18px 4px" }}>
        {(["preparing", "ready"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            style={{ minHeight: 44, border: 0, borderRadius: 9, fontWeight: 600, fontSize: 15, cursor: "pointer", background: tab === t ? "var(--ink)" : "transparent", color: tab === t ? "#fff" : "var(--ink)" }}
          >
            {t === "preparing" ? `Disiapkan (${preparing.length})` : `Siap (${ready.length})`}
          </button>
        ))}
      </div>

      {error && (
        <p className="err" role="alert" style={{ padding: "4px 18px" }}>
          {error}
        </p>
      )}

      <section style={{ padding: "8px 18px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 10, alignContent: "start", flex: 1 }}>
        {list.length === 0 && (
          <p style={{ color: "var(--mute)", border: "1px dashed var(--line)", borderRadius: 12, padding: 16, textAlign: "center", margin: 0 }}>
            {tab === "preparing" ? "Belum ada pesanan. Pesanan muncul saat pelanggan scan QR di konter." : "Tidak ada pesanan yang menunggu diambil."}
          </p>
        )}
        {list.map((o) => {
          const overdue = o.status === "ready" && o.readyAt && now - new Date(o.readyAt).getTime() > REMIND_AFTER_MS;
          return (
            <article key={o.id} style={{ border: "1px solid var(--line)", borderRadius: 16, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10, background: overdue ? "var(--amber-soft)" : "var(--card)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span className="num" style={{ fontSize: 34 }}>
                  {o.number}
                </span>
                <Reach order={o} />
              </div>
              <span style={{ fontSize: 13, color: "var(--mute)" }}>
                {o.status === "ready" && o.readyAt ? `Siap ${minutesSince(o.readyAt, now)} lalu` : minutesSince(o.createdAt, now)}
              </span>
              {o.status === "preparing" ? (
                <button
                  className="btn btn-amber"
                  onClick={() =>
                    run(
                      () => markReady(o.id),
                      setLocal(o.id, "ready"),
                      () => showToast(`${o.number} siap. Notifikasi dikirim.`, o.id),
                    )
                  }
                >
                  Siap
                </button>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: overdue && o.pushCount > 0 && o.reminders < 3 ? "repeat(2, minmax(0,1fr))" : "1fr", gap: 8 }}>
                  {overdue && o.pushCount > 0 && o.reminders < 3 && (
                    <button className="btn btn-ghost" style={{ fontSize: 15 }} onClick={() => run(() => sendReminder(o.id), undefined, () => showToast(`Pengingat untuk ${o.number} dikirim.`))}>
                      Ingatkan lagi
                    </button>
                  )}
                  <button className="btn btn-ghost" style={{ fontSize: 15 }} onClick={() => run(() => markPickedUp(o.id), setLocal(o.id, "picked_up"), () => showToast(`${o.number} sudah diambil.`))}>
                    Sudah diambil
                  </button>
                </div>
              )}
              {o.status === "preparing" && (
                <button className="btn-link" onClick={() => run(() => cancelOrder(o.id), setLocal(o.id, "cancelled"))}>
                  Hapus dari daftar
                </button>
              )}
            </article>
          );
        })}
      </section>

      <div className="no-print" style={{ position: "sticky", bottom: 0, background: "var(--card)", padding: "8px 18px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
        {toast && (
          <div role="status" style={{ background: "var(--ink)", color: "#fff", borderRadius: 14, padding: "8px 8px 8px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 15 }}>{toast.text}</span>
            {toast.undoId && (
              <button
                style={{ minHeight: 44, border: 0, background: "transparent", color: "var(--amber)", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "0 10px" }}
                onClick={() => {
                  const id = toast.undoId!;
                  setToast(null);
                  run(() => undoReady(id), setLocal(id, "preparing"));
                }}
              >
                BATALKAN
              </button>
            )}
          </div>
        )}
        {adding ? (
          <AddOrder
            onCancel={() => setAdding(false)}
            onSubmit={(n) =>
              run(
                () => addOrder(n),
                undefined,
                () => {
                  setAdding(false);
                  setTab("preparing");
                },
              )
            }
          />
        ) : (
          <button className="btn" style={{ minHeight: 58, fontSize: 18 }} onClick={() => setAdding(true)}>
            + Tambah nomor
          </button>
        )}
      </div>
    </main>
  );
}

function Reach({ order }: { order: BoardOrder }) {
  const [label, bg, fg] =
    order.pushCount > 0
      ? ["Notif aktif", "var(--teal-soft)", "#0B5E51"]
      : order.ticketCount > 0
        ? ["Halaman terbuka", "#E8EBEA", "#3A403D"]
        : ["Belum scan", "#FBE3E1", "#8C1D17"];
  return <span style={{ fontSize: 13, fontWeight: 600, padding: "3px 10px", borderRadius: 99, background: bg, color: fg, whiteSpace: "nowrap" }}>{label}</span>;
}

function AddOrder({ onSubmit, onCancel }: { onSubmit: (n: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value);
      }}
      style={{ display: "flex", gap: 8 }}
    >
      <label htmlFor="new-number" className="sr-only">
        Nomor pesanan
      </label>
      <input
        id="new-number"
        className="field num"
        style={{ fontSize: 24 }}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Nomor di struk"
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={12}
        autoFocus
      />
      <button className="btn" style={{ width: "auto" }}>
        Tambah
      </button>
      <button type="button" className="btn btn-ghost" style={{ width: "auto" }} onClick={onCancel} aria-label="Batal">
        ✕
      </button>
    </form>
  );
}
