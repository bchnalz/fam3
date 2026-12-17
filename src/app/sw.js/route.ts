/**
 * The service worker, served from /sw.js so its scope is the whole app.
 *
 * Privacy: family data is never cached. Only hashed build assets (/_next/static),
 * the app icons and the static /offline page go into Cache Storage. Pages and
 * Server Action responses always come from the network, through the privacy filter.
 *
 * Updates: each deploy bakes a new VERSION into this file. The browser installs the
 * new worker and leaves it waiting; the app then asks the reader to pull down
 * (or tap "Perbarui") and only then sends SKIP_WAITING and reloads.
 */
const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

const source = `/* fam3 service worker ${VERSION} */
const VERSION = ${JSON.stringify(VERSION)};
const SHELL = "fam3-shell-" + VERSION;
const ASSETS = "fam3-assets";
const MAX_ASSETS = 400;
const PRECACHE = ["/offline", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
  // No skipWaiting here: a new version waits until the reader agrees to refresh.
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("fam3-shell-") && key !== SHELL) await caches.delete(key);
      }
      const assets = await caches.open(ASSETS);
      const entries = await assets.keys();
      for (const req of entries.slice(0, Math.max(0, entries.length - MAX_ASSETS))) await assets.delete(req);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") self.skipWaiting();
  if (type === "GET_VERSION" && event.ports[0]) event.ports[0].postMessage(VERSION);
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed, immutable build files: cache first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }

  // Pages: always the network (fresh, private data). Offline: a friendly page.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match("/offline", { cacheName: SHELL })) || Response.error()),
    );
  }
});
`;

export function GET() {
  return new Response(source, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
