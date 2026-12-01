/* Service Worker：預先快取所有靜態檔案，讓網站在沒有網路時也能使用。
 * 建置時 scripts/build.mjs 會把下方兩個佔位符號換成實際內容。 */
const BUILD = '7b1132cc50';
const ASSETS = [
  "./",
  "./assets/icon.svg",
  "./assets/qr/qrcode.png",
  "./assets/qr/qrcode.svg",
  "./css/style.css",
  "./index.html",
  "./js/app.js",
  "./js/data/config.js",
  "./js/data/quiz.js",
  "./js/data/scenes.js",
  "./js/inference.js",
  "./js/lib/metrics.js",
  "./js/lib/multi.js",
  "./js/lib/quiz.js",
  "./js/lib/roc.js",
  "./js/quiz-ui.js",
  "./js/tab1-multi.js",
  "./js/tab1-roc.js",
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
/* 網路優先：有網路時永遠取得最新版並更新快取（4 秒逾時）；沒有網路時使用預先快取的檔案。 */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await Promise.race([fetch(e.request), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
      if (res && res.ok) { const c = await caches.open(CACHE); c.put(e.request, res.clone()); }
      return res;
    } catch (err) {
      return (await caches.match(e.request, { ignoreSearch: true })) || (await caches.match('./index.html'));
    }
  })());
});
