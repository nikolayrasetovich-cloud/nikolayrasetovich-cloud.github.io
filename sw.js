const CACHE_NAME = "bulbie-shell-v1";
const APP_SHELL = ["/bulbie.html", "/styles/bulbie.css", "/js/bulbie.js"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && request.destination !== "video") {
      const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request).then(cached => cached || (request.mode === "navigate" ? caches.match("/bulbie.html") : undefined))));
});
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {body:event.data?.text() || "У тебя новое уведомление в Bulbie"}; }
  const title = payload.title || "Bulbie";
  const options = {
    body: payload.body || "У тебя новое уведомление",
    icon: "/icons/bulbie.svg",
    badge: "/icons/bulbie.svg",
    tag: payload.tag || "bulbie-notification",
    renotify: true,
    data: {url: payload.url || "/bulbie.html"}
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/bulbie.html", self.location.origin).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list => {
    for (const client of list) if (client.url.startsWith(self.location.origin) && "focus" in client) { client.navigate(target); return client.focus(); }
    return clients.openWindow(target);
  }));
});