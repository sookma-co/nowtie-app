/* Nowtie service worker: shows order notifications and reopens the order page. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const SAFE_URL = /^\/demo(\/kasir)?(\?ready=[A-Z0-9]{1,8})?$/;

async function tellPages(message) {
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const w of wins) w.postMessage({ source: "nowtie", ...message });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "Pesanan kamu siap!";
  const isCashier = data.kind === "joined";
  event.waitUntil(
    (async () => {
      // Demo cashier: keep the customer's sealed subscription so the board can use it.
      if (isCashier && typeof data.n === "string" && typeof data.c === "string") {
        const cache = await caches.open("nowtie-kasir-inbox");
        await cache.put("/__inbox/" + data.n, new Response(JSON.stringify({ n: data.n, c: data.c })));
      }
      await tellPages({ kind: data.kind || "ready", n: data.n || null });
      await self.registration.showNotification(title, {
        body: data.body || "Silakan ambil di konter.",
        tag: data.tag || "nowtie",
        renotify: !isCashier,
        silent: Boolean(data.silent),
        requireInteraction: !isCashier,
        icon: "/icon-192.png",
        badge: "/badge-96.png",
        vibrate: isCashier ? undefined : [300, 120, 300, 120, 300],
        data: {
          tid: data.tid || null,
          url: isCashier ? "/demo/kasir" : typeof data.url === "string" && SAFE_URL.test(data.url) ? data.url : null,
        },
      });
    })(),
  );
});

async function urlForTicket(tid) {
  if (!tid) return "/";
  try {
    const cache = await caches.open("nowtie-tickets");
    const hit = await cache.match("/__ticket/" + tid);
    if (hit) {
      const path = await hit.text();
      if (/^\/t\/[A-Za-z0-9_-]{43}$/.test(path)) return path;
    }
  } catch {
    /* fall through */
  }
  return "/";
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const d = event.notification.data || {};
      const target = d.url || (await urlForTicket(d.tid));
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        const u = new URL(w.url);
        if (u.pathname + u.search === target && "focus" in w) return w.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});
