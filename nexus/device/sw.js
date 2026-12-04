// Service worker NEXUS (версия для iPad): приложение открывается и без интернета.
// Python и компоненты (pyodide/, engine/wheels/) не меняются между версиями — берутся из кэша.
// Остальное — сначала из сети (чтобы получать обновления), без сети — из кэша.
const VERSION = "__BUILD__";
const CACHE = "nexus-" + VERSION;
const IMMUTABLE = ["/pyodide/", "/engine/wheels/", "/_next/static/"];
const PRECACHE = __PRECACHE__; // все страницы и движок: открываются без интернета, даже если раньше не открывались

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const scope = self.registration.scope;
    await Promise.all(PRECACHE.map((p) => cache.add(new Request(new URL(p, scope).href, { cache: "no-cache" })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("nexus-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const immutable = IMMUTABLE.some((p) => url.pathname.includes(p));
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (immutable) {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req, { cache: "no-cache" });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") {
        const root = await cache.match(new URL("./", self.registration.scope).href);
        if (root) return root;
      }
      throw err;
    }
  })());
});
