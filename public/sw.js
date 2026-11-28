/* Где в Уфе — service worker.
 * Страницы: сначала сеть, без сети — сохранённая копия или офлайн-экран.
 * Статика (шрифты, текстуры, рисунки, сборка): из кэша, обновляется в фоне.
 * Карта: если пользователь сохранил её офлайн, диапазоны тайлов отдаются из целого файла в кэше.
 * API никогда не кэшируется. */
const VERSION = "v4";
const STATIC = `ufa-static-${VERSION}`;
const PAGES = `ufa-pages-${VERSION}`;
const TILES = "ufa-tiles-v1";
const TILE_URL = "/tiles/ufa.pmtiles";
const PRECACHE = ["/offline.html", "/fonts/onest-cyrillic-400.woff2", "/fonts/neucha-cyrillic-400.woff2", "/map/tex/paper.png", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC, PAGES, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const PRIVATE = /^\/api(\/|$)/;

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (PRIVATE.test(url.pathname)) return; // приватное — только сеть

  if (url.pathname === TILE_URL) {
    e.respondWith(tileResponse(req));
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match("/")) || caches.match("/offline.html")),
    );
    return;
  }

  if (/^\/(_next\/static|fonts|map|art|icons|vendor)\//.test(url.pathname)) {
    e.respondWith(
      caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok && res.status === 200) c.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || net;
      }),
    );
  }
});

async function tileResponse(req) {
  const cache = await caches.open(TILES);
  const full = await cache.match(TILE_URL);
  const range = req.headers.get("range");
  if (full && range) {
    const m = /bytes=(\d+)-(\d*)/.exec(range);
    if (m) {
      const buf = await full.arrayBuffer();
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
      return new Response(buf.slice(start, end + 1), {
        status: 206,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
          "Content-Length": String(end - start + 1),
        },
      });
    }
  }
  return fetch(req);
}

// сохранить карту для офлайна — по просьбе пользователя (файл ~15 МБ)
self.addEventListener("message", (e) => {
  if (e.data?.type === "cache-tiles") {
    e.waitUntil(
      fetch(TILE_URL)
        .then((res) => {
          if (!res.ok) throw new Error("tiles");
          return caches.open(TILES).then((c) => c.put(TILE_URL, res));
        })
        .then(() => e.source?.postMessage({ type: "tiles-cached" }))
        .catch(() => e.source?.postMessage({ type: "tiles-failed" })),
    );
  }
  if (e.data?.type === "tiles-status") {
    e.waitUntil(
      caches.open(TILES).then(async (c) => e.source?.postMessage({ type: "tiles-status", cached: Boolean(await c.match(TILE_URL)) })),
    );
  }
});
