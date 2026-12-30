// Lets Cubicle install as an app. Always tries the newest version first and
// only uses the saved copy when there is no internet. Notes are never saved here.
const CACHE = "cubicle-files";
const OK = [self.location.origin, "https://esm.sh", "https://fonts.googleapis.com", "https://fonts.gstatic.com"];
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url), own = url.origin === self.location.origin;
  if (e.request.method !== "GET" || !OK.includes(url.origin)) return;
  if (own && !url.href.startsWith(self.registration.scope)) return;
  const page = e.request.mode === "navigate";
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = page ? self.registration.scope : e.request;
    try {
      const res = await (own ? fetch(page ? url.href : e.request, { cache: "no-cache" }) : fetch(e.request));
      if (res.ok) e.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw err;
    }
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window" });
    return open.length ? open[0].focus() : self.clients.openWindow(self.registration.scope);
  })());
});
