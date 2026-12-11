"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { detectAlertMode } from "@/lib/browser-support";
import { unlockAudioOnFirstTap } from "@/features/customer/alerts";
import { registerServiceWorker, subscribe } from "@/features/customer/push-client";

const noop = () => () => {};

/** Browser push state shared by the demo cashier and customer screens. */
export function usePush(vapidPublicKey: string) {
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const mode = useSyncExternalStore(
    noop,
    () => detectAlertMode(navigator.userAgent, "serviceWorker" in navigator && "PushManager" in window && "Notification" in window),
    () => "push" as const,
  );
  const perm = useSyncExternalStore(
    noop,
    () => ("Notification" in window ? Notification.permission : "denied"),
    () => "default" as NotificationPermission,
  );

  useEffect(() => {
    unlockAudioOnFirstTap();
    void (async () => {
      const reg = await registerServiceWorker();
      // Already allowed earlier on this phone: reuse the subscription silently.
      if (reg && Notification.permission === "granted") {
        try {
          setSub(await subscribe(vapidPublicKey));
        } catch {
          /* ask again via the button */
        }
      }
    })();
  }, [vapidPublicKey]);

  async function enable(): Promise<PushSubscription | null> {
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      if (result !== "granted") return null;
      const s = await subscribe(vapidPublicKey);
      setSub(s);
      navigator.vibrate?.(150);
      return s;
    } catch {
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { sub, perm, mode, busy, enable };
}

/** Messages from the service worker (a push arrived while this page is open). */
export function useSwMessages(onMessage: (m: { kind: string; n: string | null }) => void) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handler = (e: MessageEvent) => {
      if (e.data?.source === "nowtie") onMessage(e.data);
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, [onMessage]);
}

export function BlockedHelp() {
  return (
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
  );
}
