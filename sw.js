
const CACHE_NAME = "liveos-shell-v44";
const SHELL_FILES = [
  "./index.html",
  "./search.html",
  "./manifest.webmanifest",
  "./assets/liveos-icon.svg",
  "./assets/liveos-icon-192.png",
  "./assets/liveos-local-ai.js",
  "./assets/liveos-ai-worker.js",
  "./rechtliches.html",
  "./assets/legal.css"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL_FILES.map(async file => {
      try {
        const response = await fetch(new Request(new URL(file, self.registration.scope), { cache: "reload" }));
        if (response.ok) await cache.put(new URL(file, self.registration.scope).href, response);
      } catch (error) {
        console.warn("LiveOS shell precache skipped:", file, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("liveos-shell-") && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const key = url.pathname.endsWith("/search.html")
            ? new URL("./search.html", self.registration.scope).href
            : url.pathname.endsWith("/rechtliches.html")
              ? new URL("./rechtliches.html", self.registration.scope).href
              : new URL("./index.html", self.registration.scope).href;
          await cache.put(key, response.clone());
          return response;
        }
      } catch {
        // Use the cached shell when navigation has no network connection.
      }
      const fallback = url.pathname.endsWith("/search.html")
        ? "./search.html"
        : url.pathname.endsWith("/rechtliches.html")
          ? "./rechtliches.html"
          : "./index.html";
      const cached = await cache.match(new URL(fallback, self.registration.scope).href);
      if (cached) return cached;
      return new Response("LiveOS ist offline. Bitte verbinde dich erneut mit dem Internet.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    })());
    return;
  }

  if (/\/(?:assets\/|manifest\.webmanifest$)/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = new URL(url.pathname, self.location.origin).href;
      const cached = await cache.match(key);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        return new Response("", { status: 504, statusText: "Offline" });
      }
    })());
  }
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url ? event.notification.data.url : "./";
  const target = new URL(rawUrl, self.location.href);
  const safeUrl = target.origin === self.location.origin ? target.href : new URL("./", self.location.href).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin)) {
        await client.focus();
        if ("navigate" in client) await client.navigate(safeUrl);
        return;
      }
    }
    await self.clients.openWindow(safeUrl);
  })());
});

self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "Du hast eine neue Erinnerung." };
  }
  const title = typeof payload.title === "string" ? payload.title : "LiveOS";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "Du hast eine neue Erinnerung.",
    icon: "./assets/liveos-icon-192.png?v=liveos-v3",
    badge: "./assets/liveos-icon-192.png?v=liveos-v3",
    tag: typeof payload.tag === "string" ? payload.tag : "liveos-push",
    data: { url: typeof payload.url === "string" ? payload.url : "./" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
