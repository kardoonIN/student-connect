// Shows a calm page when the internet drops. It never stores pages or messages, because a phone may be shared.
const CACHE = "offline-1", PAGE = "/offline.html", PICTURE = "/3d/a-house-s.webp";

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([PAGE, PICTURE].map(u => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(PAGE)));
  else if (new URL(e.request.url).pathname === PICTURE) e.respondWith(fetch(e.request).catch(() => caches.match(PICTURE)));
});
