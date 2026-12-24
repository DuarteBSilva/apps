// Service worker de limpeza.
// A app de OutSystems estava na raiz com um service worker cache-first; mudou-se para ./outsystems/.
// Este ficheiro substitui o antigo nos dispositivos que o tinham: apaga a cache antiga,
// desregista-se e recarrega as páginas que controlava. A raiz deixa de ter service worker.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("owd-cache-")).map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: "window" });
      for (const c of clients) c.navigate(c.url);
    })()
  );
});
