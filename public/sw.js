// Al Toque · service worker mínimo para mostrar avisos de pedidos nuevos
// (en Android, Chrome solo permite avisos del sistema a través de un service worker).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/negocio"));
      if (open) return open.focus();
      return self.clients.openWindow("/negocio");
    }),
  );
});
