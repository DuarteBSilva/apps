/* Service worker — cache-first. Para publicar uma atualização, aumenta CACHE_VERSION. */
const CACHE_VERSION = 'v1';
const CACHE = 'outsystems-cache-' + CACHE_VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "fonts.css",
  "manifest.webmanifest",
  "fonts/AtkinsonHyperlegible-400-latin-ext.woff2",
  "fonts/AtkinsonHyperlegible-400-latin.woff2",
  "fonts/AtkinsonHyperlegible-400i-latin-ext.woff2",
  "fonts/AtkinsonHyperlegible-400i-latin.woff2",
  "fonts/AtkinsonHyperlegible-700-latin-ext.woff2",
  "fonts/AtkinsonHyperlegible-700-latin.woff2",
  "fonts/JetBrainsMono-500-latin-ext.woff2",
  "fonts/JetBrainsMono-500-latin.woff2",
  "fonts/SchibstedGrotesk-600-latin-ext.woff2",
  "fonts/SchibstedGrotesk-600-latin.woff2",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('outsystems-cache-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error());
    })
  );
});
