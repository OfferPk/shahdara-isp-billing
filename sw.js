const CACHE_PREFIX = 'shahdara-isp-billing-';
// build.mjs rewrites CACHE_NAME (adds a content hash) and APP_FILES (every file in dist/) in dist/sw.js (#210).
const CACHE_NAME = 'shahdara-isp-billing-v37-2f188cdf79';
const APP_FILES = ["./","./app.bundle.css","./app.js","./bulk-collect.js","./chunk-2C5G6TMS.js","./chunk-3THO5D3E.js","./chunk-6O6SQFL4.js","./chunk-EFCYOAKS.js","./chunk-EKVK6JMO.js","./chunk-G5SOQM7U.js","./chunk-GCAM35YE.js","./chunk-LMGSB3PV.js","./chunk-RIDALPD6.js","./chunk-RYT4EVEN.js","./chunk-U5FS5BWP.js","./chunk-YLDGKUNO.js","./collect-setup.js","./customer-import.js","./customer-plan.js","./icon.svg","./index.html","./manifest.webmanifest","./payments-inbox.js","./screen-router.js","./urdu-font.css"];

// Bypass the HTTP cache while precaching so a new worker never stores files from the previous deploy.
const freshRequest = url => (typeof Request === 'function' ? new Request(url, { cache:'reload' }) : url);
// Only complete same-origin responses are cached; a 404/500 must never be replayed from cache.
const cacheable = response => Boolean(response && response.ok && (!response.type || response.type === 'basic'));

// Plan G — tell open pages what the worker could not do, instead of
// failing silently. Every call is guarded: the worker must never crash
// because a client list or a postMessage is unavailable (the unit-test
// harness, for example, provides clients.claim but no matchAll).
function notifyClients(message) {
  try {
    const clients = self.clients;
    if (!clients || typeof clients.matchAll !== 'function') return;
    clients.matchAll({ includeUncontrolled: true }).then(list => {
      for (const client of list || []) {
        try { client.postMessage(message); } catch {}
      }
    }).catch(() => {});
  } catch {}
}

// An app-module/asset request (it has a file extension) must never be
// answered with the app shell: that would serve HTML where the page
// expects JS/CSS and fail silently later. SPA routes have no extension
// and keep the shell fallback.
function isAssetRequest(request) {
  try {
    const path = new URL(request.url).pathname;
    return /\.(?:js|css|json|png|jpe?g|svg|webp|webmanifest|ico|woff2?|ttf|map)$/i.test(path);
  } catch {
    return false;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES.map(freshRequest))).catch(err => {
    notifyClients({ type: 'SW_PRECACHE_FAILED', cache: CACHE_NAME, error: String((err && err.message) || err) });
    throw err;
  }));
  // Update-pending button (user 2026-12-16): a new worker WAITS here.
  // It must not take control on its own — the page shows a small
  // 'new version pending' button and only the owner's tap posts
  // SKIP_WAITING (handled below), so small deploys never force a
  // refresh mid-work. A first install still activates normally
  // (there is no older worker to wait behind).
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'SW_GET_STATUS') {
    try { event.source?.postMessage({ type: 'SW_STATUS', cache: CACHE_NAME }); } catch {}
  }
});

function fetchAndCache(request) {
  return fetch(request).then(response => {
    if (cacheable(response)) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  });
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  // Voice payment model + WASM runtime (Option 1): Transformers.js owns
  // these in the Cache API. The worker must not duplicate ~67 MB into the
  // service-worker cache — let the request pass through uncached.
  try {
    const voicePath = new URL(event.request.url).pathname;
    if (/(^|\/)models\/whisper-tiny\//.test(voicePath) || /(^|\/)wasm\//.test(voicePath)) return;
  } catch {}
  // Page navigations are network-first so an online phone always gets the latest app shell.
  if (event.request.mode === 'navigate') {
    event.respondWith(fetchAndCache(event.request).catch(() => {
      notifyClients({ type: 'SW_OFFLINE_FALLBACK', url: event.request.url, cache: CACHE_NAME });
      return caches.match('./index.html');
    }));
    return;
  }
  // Plan 690 (Phase 1): a VERSIONED asset request — one carrying a
  // query string (every app file is pinned ?v=1.11.0) — goes
  // network-first. Dropping ignoreSearch alone cannot fix staleness
  // while the stamp is frozen: the stored key 'app.js?v=1.11.0' would
  // still match the old content. Network-first means a plain reload
  // after a deploy runs the new code; the cache is only the offline
  // fallback (any stamp — the content is the same file), and a
  // 404/500 is never cached (fetchAndCache's cacheable rule).
  // Unversioned asset requests keep the cache-first behaviour below
  // (offline-first for the app's own files).
  if (isAssetRequest(event.request) && new URL(event.request.url).search) {
    event.respondWith(fetchAndCache(event.request).catch(() => {
      return caches.match(event.request, { ignoreSearch: true }).then(cached => {
        if (cached && (cached.ok !== false)) return cached;
        notifyClients({ type: 'SW_ASSET_OFFLINE', url: event.request.url, cache: CACHE_NAME });
        return typeof Response === 'function'
          ? new Response('Offline — file unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } })
          : null;
      });
    }));
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch:true }).then(cached => {
      // Self-heal: ignore error responses that older workers stored (e.g. 404s from the pre-#208 build).
      if (cached && (cached.ok !== false)) return cached;
      return fetchAndCache(event.request);
    }).catch(() => {
      if (isAssetRequest(event.request)) {
        notifyClients({ type: 'SW_ASSET_OFFLINE', url: event.request.url, cache: CACHE_NAME });
        return typeof Response === 'function'
          ? new Response('Offline — file unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } })
          : null;
      }
      notifyClients({ type: 'SW_OFFLINE_FALLBACK', url: event.request.url, cache: CACHE_NAME });
      return caches.match('./index.html');
    })
  );
});
