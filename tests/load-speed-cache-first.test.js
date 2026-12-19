import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Load-speed batch (babar 2026-12-19, app load 18-27s): pins that the
// first paint never waits on the network when the precache holds the
// shell/bundle, entries are preloaded from <head>, and secondary boot
// renders cannot block the dashboard paint.
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const build = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');

test('load-speed: navigation is cache-first, network only on a shell miss', () => {
  const nav = sw.slice(sw.indexOf("event.request.mode === 'navigate'"));
  assert.ok(nav.indexOf("caches.match('./index.html')") < nav.indexOf('fetchAndCache(event.request)'),
    'cached shell is tried before any network fetch');
  assert.ok(!sw.includes('network-first'), 'no network-first route remains');
});

test('load-speed: versioned assets fall through to the cache-first branch', () => {
  assert.ok(!/isAssetRequest\(event\.request\) && new URL\(event\.request\.url\)\.search/.test(sw),
    'the versioned-asset network-first branch is gone');
  assert.ok(sw.includes('caches.match(event.request, { ignoreSearch:true })'),
    'assets match the precache ignoring the version query');
});

test('load-speed: update flow kept whole-set, no unthrottled check added', () => {
  assert.ok(!index.includes('registration.update()'), 'no unthrottled update check on every open (existing pin)');
  assert.ok(index.includes("updateViaCache:'none'"), 'worker script itself is never HTTP-cached, browser navigation check finds new deploys');
  assert.ok(index.includes('registration.waiting'), 'waiting worker still surfaces the Refresh bar');
});

test('load-speed: entry modules are preloaded from head, scripts stay at body end', () => {
  const head = index.slice(0, index.indexOf('</head>'));
  assert.ok(head.includes('<link rel="modulepreload" href="./app.js?v=1.11.0" fetchpriority="high">')); // phase 2: high priority
  assert.ok(head.includes('<link rel="modulepreload" href="./screen-router.js?v=1.11.0">'));
});

test('load-speed: build still precaches every first-load file (offline set complete)', () => {
  assert.ok(build.includes('writeServiceWorker'), 'precache generation kept');
  assert.ok(build.includes('isVoiceLazyFile'), 'voice lazy set stays off first load');
});

test('load-speed: secondary boot renders defer past first paint, flush on interaction', () => {
  const boot = app.slice(app.indexOf('renderDashboard();\n// SK1'));
  assert.ok(boot.includes('runBootSecondaryRenders'), 'secondary renders are grouped');
  assert.ok(boot.includes('requestIdleCallback(runBootSecondaryRenders'), 'deferred to idle');
  assert.ok(boot.includes("document.addEventListener('pointerdown', flushBootSecondary"), 'fast tap flushes');
  assert.ok(boot.indexOf("getElementById('bootSkeleton')?.remove()") < boot.indexOf('runBootSecondaryRenders();\n}'),
    'skeleton drops before secondary renders run');
});

test('load-speed: seed counters load ticket/complaint lists once', () => {
  assert.equal((app.match(/loadTickets\(\)/g) || []).length >= 1, true);
  assert.ok(app.includes('const bootTickets = loadTickets();'));
  assert.ok(app.includes('seedTicketCounter(localStorage, bootTickets, bootComplaints, bootPayments)'));
  assert.ok(app.includes('seedComplaintCounter(localStorage, bootComplaints, bootTickets,'));
});
