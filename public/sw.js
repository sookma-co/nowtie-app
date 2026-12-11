/* Nowtie service worker: shows order notifications and reopens the order page. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "Pesanan kamu siap!";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Silakan ambil di konter.",
      tag: data.tag || "nowtie",
      renotify: true,
      requireInteraction: true,
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      vibrate: [300, 120, 300, 120, 300],
      data: { tid: data.tid || null, url: typeof data.url === "string" && /^\/demo(\?ready=[A-Z0-9]{1,8})?$/.test(data.url) ? data.url : null },
    }),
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
        if (d.url && u.pathname === "/demo" && "navigate" in w) return w.navigate(target).then((c) => c && c.focus());
      }
      return self.clients.openWindow(target);
    })(),
  );
});
