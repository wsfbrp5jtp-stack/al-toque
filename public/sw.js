// Al Toque · service worker: avisos de pedidos nuevos para los negocios.
// Recibe las notificaciones push aunque la página esté cerrada: suena y vibra.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Preferencias guardadas desde el panel (Avisos → Vibrar)
function readPrefs() {
  return caches
    .open("altoque-prefs")
    .then((c) => c.match("/__altoque_prefs"))
    .then((r) => (r ? r.json() : {}))
    .catch(() => ({}));
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "🛍️ ¡Pedido nuevo en Al Toque!";
  event.waitUntil(
    readPrefs().then((prefs) =>
      self.registration.showNotification(title, {
        body: data.body || "Toca para ver el pedido.",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: "altoque-pedido-" + Date.now(),
        renotify: true,
        requireInteraction: true,
        vibrate: prefs.vibrate === false ? [] : [500, 200, 500, 200, 500, 200, 800],
        silent: false,
        data: { url: data.url || "/negocio" },
      }),
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/negocio";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/negocio"));
      if (open) return open.focus();
      return self.clients.openWindow(url);
    }),
  );
});
