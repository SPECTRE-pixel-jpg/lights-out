const VERSION = "lightsout-v-7b3fb6d6cd22";
const DATEIEN = ["./","./index.html","./stil.css","./app.js","./daten.js","./krypto.js","./wolke.js","./abgleich.js","./tmdb.js","./frei.js","./quelle.js","./konfig.js","./manifest.webmanifest","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png"];
// Offline-Speicher von Lights Out (wird von build.js mit VERSION und DATEIEN gefüllt)
const BILDER = "lightsout-bilder";
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
// nur eigene alte Versionen löschen, GymLog liegt unter derselben Adresse
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((x) => /^lightsout-v-/.test(x) && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (["image.tmdb.org", "upload.wikimedia.org", "static.tvmaze.com"].includes(url.hostname)) { e.respondWith(bild(e.request)); return; }
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request.mode === "navigate" ? "./index.html" : e.request, { ignoreSearch: true })).then((t) => t || fetch(e.request)));
});
async function bild(anfrage) {
  const c = await caches.open(BILDER), da = await c.match(anfrage.url);
  if (da) return da;
  const r = await fetch(anfrage.url, { mode: "cors", credentials: "omit" });
  if (r.ok) c.put(anfrage.url, r.clone()).then(async () => { const k = await c.keys(); if (k.length > 600) await Promise.all(k.slice(0, 100).map((x) => c.delete(x))); }).catch(() => {});
  return r;
}
