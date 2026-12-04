// Service worker NEXUS (версия для iPad): приложение открывается и без интернета.
// Python и компоненты (pyodide/, engine/wheels/) не меняются между версиями — берутся из кэша.
// Остальное — сначала из сети (чтобы получать обновления), без сети — из кэша.
const VERSION = "20261204174039";
const CACHE = "nexus-" + VERSION;
const IMMUTABLE = ["/pyodide/", "/engine/wheels/", "/_next/static/"];
const PRECACHE = ["./", "./404/", "./_not-found/", "./agents/", "./automation/", "./clients/", "./core/", "./council/", "./crm/", "./finance/", "./knowledge/", "./market/", "./missions/", "./opportunities/", "./reports/", "./settings/", "./sites/", "./manifest.webmanifest", "./engine/manifest.json", "./engine/backend-6d6ca01ac5.zip", "./engine/nexus-worker.mjs", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./_next/static/LRdx9tn9-TkFQPLjvsBGD/_buildManifest.js", "./_next/static/LRdx9tn9-TkFQPLjvsBGD/_clientMiddlewareManifest.js", "./_next/static/LRdx9tn9-TkFQPLjvsBGD/_ssgManifest.js", "./_next/static/chunks/00822_5z8_ivi.js", "./_next/static/chunks/01e0khvvt8m8j.js", "./_next/static/chunks/01kad-maut62g.js", "./_next/static/chunks/0cz1d0mv5g_q7.js", "./_next/static/chunks/0rf9t2-jkgvn7.js", "./_next/static/chunks/0ssafzbr4z987.js", "./_next/static/chunks/0stenwajtsb_8.js", "./_next/static/chunks/10r7dxt_uz014.js", "./_next/static/chunks/10vselkte4gdk.js", "./_next/static/chunks/15i0vlsnc_je0.js", "./_next/static/chunks/16_s62ih_-mjk.js", "./_next/static/chunks/19ek9nqhcenfa.js", "./_next/static/chunks/1cpkjji3rypcn.js", "./_next/static/chunks/1ec46q-hzwwxb.js", "./_next/static/chunks/1n_xp3_fbqwl4.css", "./_next/static/chunks/1s-cse9vf7awd.js", "./_next/static/chunks/1s5r7-0dw0kp9.js", "./_next/static/chunks/1xucwbih0mtfa.js", "./_next/static/chunks/1z55_-9zn6578.js", "./_next/static/chunks/2-vij4zbutjn4.js", "./_next/static/chunks/21ia8it2psm2i.js", "./_next/static/chunks/2blbw0d6jy4ng.js", "./_next/static/chunks/2rdbokmll0ctc.js", "./_next/static/chunks/3_qi_na2eoksf.js", "./_next/static/chunks/3e_47axvagoy1.js", "./_next/static/chunks/3jagh9gy9pg57.js", "./_next/static/chunks/3kd0gwfm-w7nu.js", "./_next/static/chunks/3lm7r5m_kx29y.js", "./_next/static/chunks/3uz3vx_79cdrd.js", "./_next/static/chunks/3wv_n_3w6ua38.js", "./_next/static/chunks/41m3vbhl2m_fx.js", "./_next/static/chunks/43y_pmugz03cz.js", "./_next/static/chunks/turbopack-2hgrv-x31w1rn.js"]; // все страницы и движок: открываются без интернета, даже если раньше не открывались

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
