/* RGCE Admin - service worker (own file name and own cache name, separate from the Add Customer app)
   Fast + always latest:
   - Same-site files open INSTANTLY from the saved copy, and a fresh copy is fetched at the same moment.
   - If the fresh page is newer, the page is told ("rgce-update") so it can offer / apply the new version.
   - Offline: the saved copy keeps working.
   - Firebase / Google / other sites are never touched, so data is never cached here. */
const VERSION = 'rgce-admin-v6';
const CORE = ['./', './index.html', './admin-manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rgce-admin-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const tell = () => self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage({ type: 'rgce-update' })));
const tag = r => r && (r.headers.get('etag') || r.headers.get('last-modified'));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.searchParams.has('_v')) return;   // ?_v= = version check: always straight to the server
  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION), hit = await cache.match(key);
    const net = fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(async res => {
      if (res.ok) {
        const changed = hit && isPage && tag(res) && tag(hit) && tag(res) !== tag(hit);
        await cache.put(key, res.clone());
        if (changed) tell();
      }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (req.mode === 'navigate' ? await cache.match('./index.html') : null) || Response.error();
  })());
});
