import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const workerSource = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function createWorker({ cacheNames = [], entries = [] } = {}) {
  const origin = 'https://billing.example';
  const handlers = new Map();
  const names = new Set(cacheNames);
  const stored = new Map([...names].map(name => [name, new Map()]));
  const deleted = [];
  const added = [];
  const matchOptions = [];
  const fetched = [];
  let fetchImpl = async request => {
    fetched.push(request.url);
    throw new Error('offline');
  };
  let skipWaitingCalls = 0;
  let claimCalls = 0;

  const urlFor = request => new URL(typeof request === 'string' ? request : request.url, `${origin}/`);
  for (const [name, path, value] of entries) {
    names.add(name);
    if (!stored.has(name)) stored.set(name, new Map());
    stored.get(name).set(urlFor(path).pathname, value);
  }
  const cacheFor = name => {
    names.add(name);
    if (!stored.has(name)) stored.set(name, new Map());
    return {
      addAll: async files => { added.push({ name, files:[...files] }); },
      put: async (request, response) => { stored.get(name).set(urlFor(request).pathname, response); }
    };
  };
  const caches = {
    open: async name => cacheFor(name),
    keys: async () => [...names],
    delete: async name => {
      deleted.push(name);
      stored.delete(name);
      return names.delete(name);
    },
    match: async (request, options = {}) => {
      matchOptions.push(options);
      const pathname = urlFor(request).pathname;
      for (const name of names) {
        const value = stored.get(name)?.get(pathname);
        if (value !== undefined) return value;
      }
      return undefined;
    }
  };
  const self = {
    location:{ origin },
    addEventListener:(type, callback) => handlers.set(type, callback),
    skipWaiting:() => { skipWaitingCalls += 1; return Promise.resolve(); },
    clients:{ claim:() => { claimCalls += 1; return Promise.resolve(); } }
  };
  runInNewContext(workerSource, { self, caches, fetch:request => fetchImpl(request), URL, Promise, Response });

  return {
    names,
    deleted,
    added,
    matchOptions,
    fetched,
    get skipWaitingCalls() { return skipWaitingCalls; },
    get claimCalls() { return claimCalls; },
    setFetch:fn => { fetchImpl = fn; },
    async dispatch(type, request) {
      const waits = [];
      let responsePromise;
      let responded = false;
      const event = {
        request,
        waitUntil:promise => waits.push(Promise.resolve(promise)),
        respondWith:promise => { responded = true; responsePromise = Promise.resolve(promise); }
      };
      handlers.get(type)(event);
      await Promise.all(waits);
      return { responded, response:responded ? await responsePromise : undefined };
    }
  };
}

test('worker install precaches the offline shell and WAITS (no auto takeover)', async () => {
  // Update-pending button (user 2026-12-16): install must not
  // skipWaiting — the owner taps Update when ready.
  const worker = createWorker();
  await worker.dispatch('install');
  assert.equal(worker.skipWaitingCalls, 0);
  assert.equal(worker.added.length, 1);
  assert.equal(worker.added[0].name, 'shahdara-isp-billing-v37');
  assert.deepEqual(worker.added[0].files, [
    './','./index.html','./styles.css','./dashboard.css','./nav.css','./app.js','./dashboard.js','./dashboard-charts.js','./nav.js','./form-validation.js','./profile-labels.js',
    './profile-ui.js','./receipt.js','./package-catalog.js','./core.js','./phase3.js','./owner-insights.js','./owner-ui.js','./backup-store.js','./duplicate-detection.js','./manifest.webmanifest','./icon-192.png'
  ]);
});

test('worker activation removes only older Shahdara caches and claims clients', async () => {
  const worker = createWorker({ cacheNames:[
    'shahdara-isp-billing-v19',
    'another-pwa-cache-v3',
    'tool-cache',
    'shahdara-isp-billing-v23',
    'shahdara-isp-billing-v30',
    'shahdara-isp-billing-v31',
    'shahdara-isp-billing-v32',
    'shahdara-isp-billing-v33',
    'shahdara-isp-billing-v34',
    'shahdara-isp-billing-v35',
    'shahdara-isp-billing-v36',
    'shahdara-isp-billing-v37'
  ] });
  await worker.dispatch('activate');
  assert.deepEqual(worker.deleted, ['shahdara-isp-billing-v19','shahdara-isp-billing-v23','shahdara-isp-billing-v30','shahdara-isp-billing-v31','shahdara-isp-billing-v32','shahdara-isp-billing-v33','shahdara-isp-billing-v34','shahdara-isp-billing-v35','shahdara-isp-billing-v36']);
  assert.deepEqual([...worker.names].sort(), ['another-pwa-cache-v3','shahdara-isp-billing-v37','tool-cache'].sort());
  assert.equal(worker.claimCalls, 1);
});

// Load-speed fix (babar 2026-12-19, supersedes Plan 690 network-first):
// a versioned asset is served CACHE-FIRST from the precache, so opening
// the app online does not re-download the bundle (measured ~2.2 MB
// gzip per open, 18-27s skeleton on the owner's phone). Updates still
// arrive whole: content-hashed cache name, new worker precaches in the
// background and waits for the owner's Refresh tap. The network is
// only for a cache miss; offline with no cache entry is a 503 asset
// response, never the shell.
test('worker serves a versioned app-module request from cache first, network only on a miss (load-speed)', async () => {
  const worker = createWorker({
    cacheNames:['shahdara-isp-billing-v37'],
    entries:[['shahdara-isp-billing-v37','/app.js','cached module'],['shahdara-isp-billing-v37','/styles.css','cached styles']]
  });
  const fresh = { ok:true, status:200, type:'basic', body:'fresh module', clone() { return this; } };
  worker.setFetch(async request => { worker.fetched.push(request.url); return fresh; });
  const online = await worker.dispatch('fetch', { url:'https://billing.example/app.js?v=1.10.0', method:'GET' });
  assert.equal(online.responded, true);
  assert.equal(online.response, 'cached module', 'online, a versioned asset comes from the precache instantly');
  assert.deepEqual(worker.fetched, [], 'no network fetch when the precache holds the asset');
  assert.equal(worker.matchOptions[0].ignoreSearch, true, 'the cache match ignores the version query');
  worker.setFetch(async () => { throw new Error('offline'); });
  const offline = await worker.dispatch('fetch', { url:'https://billing.example/styles.css?v=1.10.0', method:'GET' });
  assert.equal(offline.responded, true);
  assert.equal(offline.response, 'cached styles', 'offline, the cached copy is still served');
  const miss = await worker.dispatch('fetch', { url:'https://billing.example/never-cached.js?v=1.10.0', method:'GET' });
  assert.equal(miss.response.status, 503, 'a cache miss offline is a 503 asset, never the shell');
});

test('worker falls back to its cached app shell when a same-origin request fails offline', async () => {
  const worker = createWorker({
    cacheNames:['shahdara-isp-billing-v37'],
    entries:[['shahdara-isp-billing-v37','./index.html','cached offline shell']]
  });
  const result = await worker.dispatch('fetch', { url:'https://billing.example/uncached-route', method:'GET' });
  assert.equal(result.responded, true);
  assert.equal(result.response, 'cached offline shell');
  assert.deepEqual(worker.fetched, ['https://billing.example/uncached-route']);
});

test('worker leaves non-GET and cross-origin requests to the browser', async () => {
  const worker = createWorker();
  const post = await worker.dispatch('fetch', { url:'https://billing.example/records', method:'POST' });
  const external = await worker.dispatch('fetch', { url:'https://wa.me/12345678', method:'GET' });
  assert.equal(post.responded, false);
  assert.equal(external.responded, false);
  assert.deepEqual(worker.fetched, []);
});

test('worker never caches error responses and refetches error responses stored by older workers (#210)', async () => {
  const worker = createWorker({
    cacheNames:['shahdara-isp-billing-v37'],
    entries:[['shahdara-isp-billing-v37','/dashboard-otdr.js',{ ok:false, status:404, type:'basic', body:'stale 404' }]]
  });
  const fresh = { ok:true, status:200, type:'basic', body:'fresh module', clone() { return this; } };
  worker.setFetch(async request => { worker.fetched.push(request.url); return fresh; });
  const healed = await worker.dispatch('fetch', { url:'https://billing.example/dashboard-otdr.js?v=1.10.0', method:'GET' });
  assert.equal(healed.response, fresh, 'a cached 404 is not served');
  assert.deepEqual(worker.fetched, ['https://billing.example/dashboard-otdr.js?v=1.10.0']);

  const missing = { ok:false, status:404, type:'basic', body:'404', clone() { throw new Error('error responses must not be cloned into the cache'); } };
  worker.setFetch(async () => missing);
  const notFound = await worker.dispatch('fetch', { url:'https://billing.example/nope.js', method:'GET' });
  assert.equal(notFound.response, missing);
});

test('worker serves page navigations from the cached shell first, network only on a miss (load-speed)', async () => {
  const worker = createWorker({
    cacheNames:['shahdara-isp-billing-v37'],
    entries:[['shahdara-isp-billing-v37','./index.html','cached shell']]
  });
  const page = { ok:true, status:200, type:'basic', body:'fresh shell', clone() { return this; } };
  worker.setFetch(async () => page);
  const online = await worker.dispatch('fetch', { url:'https://billing.example/', method:'GET', mode:'navigate' });
  assert.equal(online.response, 'cached shell', 'the precached shell paints instantly, no network wait');
  worker.setFetch(async () => { throw new Error('offline'); });
  const offline = await worker.dispatch('fetch', { url:'https://billing.example/', method:'GET', mode:'navigate' });
  assert.equal(offline.response, 'cached shell');
});
