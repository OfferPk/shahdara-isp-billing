const CACHE_PREFIX = 'shahdara-isp-billing-';
// build.mjs rewrites CACHE_NAME (adds a content hash) and APP_FILES (every file in dist/) in dist/sw.js (#210).
const CACHE_NAME = 'shahdara-isp-billing-v37-153617b8b9';
const APP_FILES = ["./","./app.bundle.css","./app.js","./bulk-collect.js","./chunk-3QJ5BWOS.js","./chunk-3T3ZDAHF.js","./chunk-3VKEDSQU.js","./chunk-GQX6QXLK.js","./chunk-H7RZA4KL.js","./chunk-HB3RDR34.js","./chunk-HRZGK4V7.js","./chunk-KKNFSNWO.js","./chunk-MPSSL6LX.js","./chunk-NEILFYIL.js","./chunk-QQATDBYL.js","./chunk-STUUIXUC.js","./chunk-SYZ3XXQ7.js","./chunk-UAHEWJSB.js","./chunk-YDYU2YAZ.js","./collect-setup.js","./customer-import.js","./customer-plan.js","./index.html","./manifest.webmanifest","./payments-inbox.js","./screen-router.js","./urdu-font.css","./views/analytics.html","./views/dialogs.html"];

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
// and keep the shell fallback. Load phase-4: .html is an asset too — the
// lazy analytics fragment (views/analytics.html) must never be answered
// with the whole shell, which the loader would inject into the view.
function isAssetRequest(request) {
  try {
    const path = new URL(request.url).pathname;
    return /\.(?:html?|js|css|json|png|jpe?g|svg|webp|webmanifest|ico|woff2?|ttf|map)$/i.test(path);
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
  // Load-speed fix (babar 2026-12-19: 18-27s skeleton on his phone):
  // navigations and versioned assets used to go network first, so every
  // online open re-downloaded the shell + app bundle (~2.2 MB gzip
  // measured: index 404 KB + app.js 1.53 MB + CSS 216 KB) before the
  // dashboard could paint, even though the precache already held the
  // exact same files. Updates do not need that: the cache name
  // is content-hashed per deploy, a new worker precaches the new set in
  // the background and WAITS, and the owner taps Refresh (SKIP_WAITING)
  // to swap the whole consistent set at once. So serve the precached
  // shell/assets instantly (cache-first); the network is only for a
  // cache miss (first install / evicted cache), and the offline
  // fallbacks + notices below are unchanged.
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.match('./index.html').then(cached => {
      if (cached && (cached.ok !== false)) return cached;
      return fetchAndCache(event.request).catch(() => {
        notifyClients({ type: 'SW_OFFLINE_FALLBACK', url: event.request.url, cache: CACHE_NAME });
        return caches.match('./index.html');
      });
    }));
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: /\.(?:js|css)$/i.test(new URL(event.request.url).pathname) }).then(cached => {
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
