// Service worker of the GitHub Pages site (copied to the site's root as sw.js by scripts/pages-failsafe.cjs, which
// fills in BUILD and FILES). It keeps the whole site in the browser: the presentation, the speaker notes, the web app
// with all its screens and images, the bake. After one visit with a connection everything opens without internet.
//
// - install: downloads every file of this build into its own cache (progress goes to the open pages); a file that
//   fails is retried, and if one still fails the install fails and runs again on the next visit
// - activate: replaces the previous build's cache at once, so a deploy arrives with the next load
// - fetch: from the cache first (one consistent build, no waiting for the network), else from the network; query
//   strings are ignored (?embed=1, ?v=…, ?r=…, ?<bake hash>); app routes (/app/capture/review) get the app's page
const BUILD = '__BUILD__';
const FILES = __FILES__;
const CACHE = 'frugio-' + BUILD;
const BASE = new URL('./', self.location).href;

const tell = (msg) => self.clients.matchAll({ includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage(msg)));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let done = 0, next = 0;
    const one = async (f) => {
      const url = new URL(f, BASE).href;
      for (let t = 0; ; t++) {
        try {
          // ?sw=<build>: a URL the CDN has not cached, so right after a deploy no file of the previous build slips in
          const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'sw=' + BUILD, { cache: 'reload' });
          if (!r.ok) throw new Error(f + ': ' + r.status);
          await cache.put(url, r);
          // a folder's page also under the folder's own URL (./ and app/)
          if (/(^|\/)index\.html$/.test(f)) await cache.put(url.replace(/index\.html$/, ''), (await cache.match(url)).clone());
          break;
        } catch (er) { if (t >= 2) throw er; await new Promise((r) => setTimeout(r, 1000 * (t + 1))); }
      }
      done++; if (done % 10 === 0 || done === FILES.length) tell({ type: 'frugio-offline', done, total: FILES.length });
    };
    const worker = async () => { while (next < FILES.length) await one(FILES[next++]); };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    await self.skipWaiting();
  })().catch((er) => { tell({ type: 'frugio-offline', error: String(er && er.message) }); throw er; }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('frugio-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    tell({ type: 'frugio-offline', ready: true, build: BUILD });
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'frugio-offline?') caches.has(CACHE).then((ok) => e.source && e.source.postMessage({ type: 'frugio-offline', ready: ok && self.registration.active === self, build: BUILD }));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (!req.url.startsWith(BASE) || (req.method !== 'GET' && req.method !== 'HEAD')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const url = req.url.split('#')[0];
    let hit = await cache.match(url, { ignoreSearch: true });
    // a route of the single-page app: its page (GitHub Pages does the same with 404.html)
    if (!hit && req.mode === 'navigate' && url.startsWith(BASE + 'app/')) hit = await cache.match(BASE + 'app/index.html');
    if (hit) return req.method === 'HEAD' ? new Response(null, { status: 200, headers: hit.headers }) : hit;
    try { return await fetch(req); }
    catch (er) { return new Response('Offline und nicht im Speicher: ' + url, { status: 504, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
  })());
});
