const cacheName = "family-hub-shell-__BUILD__";
const assets = __ASSETS__.map((p) => new URL(p, self.registration.scope).href);
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("family-hub-shell-") && k !== cacheName)
          await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data === "apply") self.skipWaiting();
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith(self.registration.scope)) return;
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r).catch(() =>
        caches
          .open(cacheName)
          .then((c) =>
            c.match(assets.includes(r.url) ? r.url : new URL("index.html", self.registration.scope).href),
          ),
      ),
    );
    return;
  }
  if (assets.includes(r.url))
    e.respondWith(
      caches.open(cacheName).then(async (c) => (await c.match(r)) || fetch(r)),
    );
});
self.addEventListener("push", (e) => {
  let id = "";
  try {
    id = e.data.json().id || "";
  } catch {}
  e.waitUntil(
    self.registration.showNotification("Family Hub", {
      body: "家庭有一則新通知，點開查看。",
      icon: "art/icon-192.png",
      tag: id || undefined,
      data: { id },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = e.notification.data?.id;
  const url =
    self.registration.scope +
    "#/" +
    (/^[0-9a-f-]{36}$/i.test(id) ? "item/" + id : "notifications");
  e.waitUntil(clients.openWindow(url));
});
