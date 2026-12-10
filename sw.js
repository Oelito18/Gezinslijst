// Bewaart de app-bestanden zodat hij snel opent. Gegevens komen altijd live uit de database.
const CACHE = 'gezinslijst-v2';
const FILES = ['./', './index.html', './style.css', './app.js', './db.js', './logic.js', './seed.js', './config.js', './manifest.webmanifest', './icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const isApp = url.origin === location.origin;
  const isLib = url.hostname === 'cdn.jsdelivr.net';
  if (!isApp && !isLib) return; // database-verkeer nooit cachen
  // Eerst netwerk (altijd de nieuwste versie), cache als je offline bent
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
