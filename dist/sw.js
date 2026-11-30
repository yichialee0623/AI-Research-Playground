/* Service Worker：預先快取所有靜態檔案，讓網站在沒有網路時也能使用。
 * 建置時 scripts/build.mjs 會把下方兩個佔位符號換成實際內容。 */
const BUILD = '60ca740322';
const ASSETS = [
  "./",
  "./assets/icon.svg",
  "./assets/qr/qrcode.png",
  "./assets/qr/qrcode.svg",
  "./css/style.css",
  "./index.html",
  "./js/app.js",
  "./js/data/config.js",
  "./js/data/scenes.js",
  "./js/inference.js",
  "./js/lib/metrics.js",
  "./js/tab1.js",
  "./js/tab2.js",
  "./js/ui.js",
  "./manifest.webmanifest"
];
const CACHE = 'pg-' + BUILD;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pg-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});
