// Installation refill batch: lazy-telecom + dashboard-place + staff-performance
// damaged-shape guards (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTelecomChartsLoaded,
  renderTelecomChartsNow,
  queueTelecomCharts,
  resetTelecomLoaderForTests,
  showLazySkeleton,
  clearLazySkeleton,
  setLazyBusy,
} from '../lazy-telecom.js';
import {
  DASHBOARD_PLACE_KEY,
  collectDashboardPlace,
  saveDashboardPlace,
  loadDashboardPlace,
  restoreDashboardPlace,
  bindDashboardPlaceKeeping,
} from '../dashboard-place.js';
import {
  normalizeStaffPerformanceNote,
  normalizeStaffPerformanceNoteList,
  recordStaffPerformanceNote,
  staffPerformanceNotesSorted,
  staffPerformanceNoteSummaryText,
  staffPerformanceNoteCsv,
} from '../staff-performance.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await tick(); };
const note = (id, staff, period, extra = {}) => ({
  id, staff, period,
  strengths: 'Fake strength',
  areasToImprove: 'Fake area',
  reviewer: 'Fake Reviewer',
  ...extra,
});
const fakeStorage = () => {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

test('1 invalid telecom module never stays loaded; retry re-imports', async () => {
  resetTelecomLoaderForTests();
  await assert.rejects(
    () => renderTelecomChartsNow({}, new Date(), {}, () => Promise.resolve({ nope: true })),
    /damaged/,
  );
  assert.equal(isTelecomChartsLoaded(), false);
  let rendered = 0;
  await renderTelecomChartsNow({}, new Date(), {}, () => Promise.resolve({
    renderTelecomCharts: () => { rendered++; },
  }));
  assert.equal(rendered, 1);
  assert.equal(isTelecomChartsLoaded(), true);
});

test('2 re-queue replaces the pending observer; one render only', async () => {
  resetTelecomLoaderForTests();
  const callbacks = [];
  let disconnects = 0;
  class FakeIO {
    constructor(cb) { callbacks.push(cb); }
    observe() {}
    disconnect() { disconnects++; }
  }
  let renders = 0;
  const env = {
    document: { querySelector: () => ({ id: 'region' }) },
    IntersectionObserver: FakeIO,
    importer: () => Promise.resolve({ renderTelecomCharts: () => { renders++; } }),
  };
  queueTelecomCharts({ tag: 1 }, new Date(), {}, env);
  queueTelecomCharts({ tag: 2 }, new Date(), {}, env);
  callbacks.forEach((cb) => cb([{ isIntersecting: true }]));
  await flush();
  assert.ok(disconnects >= 1);
  assert.equal(renders, 1);
});

test('3 damaged IntersectionObserver entries never throw or render', async () => {
  resetTelecomLoaderForTests();
  let callback;
  class FakeIO {
    constructor(cb) { callback = cb; }
    observe() {}
    disconnect() {}
  }
  let renders = 0;
  const env = {
    document: { querySelector: () => ({ id: 'region' }) },
    IntersectionObserver: FakeIO,
    importer: () => Promise.resolve({ renderTelecomCharts: () => { renders++; } }),
  };
  queueTelecomCharts({}, new Date(), {}, env);
  assert.doesNotThrow(() => { callback(null); callback([null, undefined, {}]); });
  await flush();
  assert.equal(renders, 0);
});

test('4 observer.observe throwing falls back to idle scheduling', async () => {
  resetTelecomLoaderForTests();
  class FakeIO {
    observe() { throw new Error('observe gone'); }
    disconnect() {}
  }
  let renders = 0;
  const env = {
    document: { querySelector: () => ({ id: 'region' }) },
    IntersectionObserver: FakeIO,
    requestIdleCallback: (cb) => cb(),
    importer: () => Promise.resolve({ renderTelecomCharts: () => { renders++; } }),
  };
  queueTelecomCharts({}, new Date(), {}, env);
  await flush();
  assert.equal(renders, 1);
});

test('5 requestIdleCallback throwing falls back instead of never loading', async () => {
  resetTelecomLoaderForTests();
  let renders = 0;
  const env = {
    document: { querySelector: () => ({ id: 'region' }) },
    IntersectionObserver: null,
    requestIdleCallback: () => { throw new Error('ric gone'); },
    setTimeout: (fn) => { fn(); return 1; },
    importer: () => Promise.resolve({ renderTelecomCharts: () => { renders++; } }),
  };
  queueTelecomCharts({}, new Date(), {}, env);
  await flush();
  assert.equal(renders, 1);
});

test('6 damaged options normalised; failure toasts once from latest args', async () => {
  resetTelecomLoaderForTests();
  let seenOptions = 'unset';
  const env = {
    document: { querySelector: () => ({ id: 'region' }) },
    requestIdleCallback: (cb) => cb(),
    importer: () => Promise.resolve({
      renderTelecomCharts: (state, date, options) => { seenOptions = options; },
    }),
  };
  queueTelecomCharts({}, new Date(), null, env);
  await flush();
  assert.ok(seenOptions && typeof seenOptions === 'object');

  resetTelecomLoaderForTests();
  const toasts = [];
  const failing = {
    document: { querySelector: () => ({ id: 'region' }) },
    requestIdleCallback: (cb) => cb(),
    importer: () => Promise.reject(new Error('offline fake')),
  };
  queueTelecomCharts({}, new Date(), { onToast: () => toasts.push('old') }, failing);
  queueTelecomCharts({}, new Date(), { onToast: () => toasts.push('new') }, failing);
  await flush();
  assert.deepEqual(toasts, ['new']);
});

test('7 skeleton label guard and existing skeleton label update', () => {
  const makeNode = () => ({
    className: '', children: [], style: {},
    setAttribute() {},
    appendChild(child) { this.children.push(child); },
  });
  const doc = { createElement: () => makeNode() };
  let skeleton = null;
  const container = {
    ownerDocument: doc,
    querySelector: () => skeleton,
    prepend(node) { skeleton = node; },
    appendChild(node) { skeleton = node; },
    setAttribute() {},
  };
  showLazySkeleton(container, { bad: true });
  assert.equal(skeleton.children[0].textContent, 'Loading…');
  showLazySkeleton(container, 'Loading fake charts');
  assert.equal(skeleton.children[0].textContent, 'Loading fake charts');
});

test('8 clearLazySkeleton removes every skeleton, removeChild fallback', () => {
  const removed = [];
  const a = { name: 'a', parentNode: null };
  const b = { name: 'b', parentNode: null };
  const container = {
    querySelector: () => a,
    querySelectorAll: () => [a, b],
    removeChild(node) { removed.push(node.name); },
    removeAttribute() {},
  };
  a.parentNode = container;
  b.parentNode = container;
  clearLazySkeleton(container);
  assert.deepEqual(removed, ['a', 'b']);
});

test('9 setLazyBusy false without removeAttribute sets aria-busy false', () => {
  const element = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  setLazyBusy(element, true);
  assert.equal(element.attrs['aria-busy'], 'true');
  setLazyBusy(element, false);
  assert.equal(element.attrs['aria-busy'], 'false');
});

test('10 array-shaped dashboard place is refused, never guessed', () => {
  const storage = fakeStorage();
  const arrayPlace = [];
  arrayPlace.scrollY = 500;
  arrayPlace.openSectionId = null;
  assert.equal(saveDashboardPlace(storage, arrayPlace), false);
  const stored = fakeStorage();
  stored.setItem(DASHBOARD_PLACE_KEY, JSON.stringify([500, null]));
  assert.equal(loadDashboardPlace(stored), null);
});

test('11 whitespace section id refused on save, trimmed elsewhere', () => {
  const storage = fakeStorage();
  assert.equal(saveDashboardPlace(storage, { scrollY: 10, openSectionId: '   ' }), false);
  assert.equal(saveDashboardPlace(storage, { scrollY: 10, openSectionId: '  fakeSection  ' }), true);
  assert.equal(loadDashboardPlace(storage).openSectionId, 'fakeSection');
  const doc = {
    getElementById: () => ({ querySelectorAll: () => [{ id: '   ' }, { id: ' fakeTwo ' }] }),
  };
  assert.equal(collectDashboardPlace(doc, { scrollY: 5 }).openSectionId, 'fakeTwo');
});

test('12 damaged scrollY in collect reads as top, never Infinity', () => {
  assert.equal(collectDashboardPlace(null, { scrollY: Infinity }).scrollY, 0);
  assert.equal(collectDashboardPlace(null, { scrollY: '500' }).scrollY, 0);
  assert.equal(collectDashboardPlace(null, { scrollY: true }).scrollY, 0);
  assert.equal(collectDashboardPlace(null, { scrollY: 250 }).scrollY, 250);
});

test('13 collect never throws on a damaged document', () => {
  const throwing = { getElementById: () => { throw new Error('doc gone'); } };
  assert.deepEqual(collectDashboardPlace(throwing, { scrollY: 42 }), { scrollY: 42, openSectionId: null });
  const nonIterable = { getElementById: () => ({ querySelectorAll: () => ({ not: 'iterable' }) }) };
  assert.deepEqual(collectDashboardPlace(nonIterable, { scrollY: 7 }), { scrollY: 7, openSectionId: null });
});

test('14 restore survives throwing tab callback, frozen section, throwing scroll', () => {
  const storage = fakeStorage();
  saveDashboardPlace(storage, { scrollY: 640, openSectionId: 'fakeSection' });
  const section = { open: false };
  const calls = [];
  const place = restoreDashboardPlace(
    { getElementById: () => section },
    { scrollTo: (x, y) => calls.push([x, y]) },
    storage,
    () => { throw new Error('tab gone'); },
  );
  assert.equal(section.open, true);
  assert.deepEqual(calls, [[0, 640]]);
  assert.equal(place.scrollY, 640);

  const frozen = {};
  Object.defineProperty(frozen, 'open', {
    get: () => false,
    set: () => { throw new Error('frozen'); },
  });
  const calls2 = [];
  assert.doesNotThrow(() => restoreDashboardPlace(
    { getElementById: () => frozen },
    { scrollTo: (x, y) => calls2.push([x, y]) },
    storage,
  ));
  assert.deepEqual(calls2, [[0, 640]]);
  assert.doesNotThrow(() => restoreDashboardPlace(
    { getElementById: () => section },
    { scrollTo: () => { throw new Error('scroll gone'); } },
    storage,
  ));
});

test('15 place keeping survives throwing bind, rAF and teardown', () => {
  const stopBad = bindDashboardPlaceKeeping(
    { addEventListener: () => { throw new Error('bind gone'); } },
    null,
    fakeStorage(),
  );
  assert.equal(typeof stopBad, 'function');
  assert.doesNotThrow(stopBad);

  const storage = fakeStorage();
  const listeners = new Map();
  const viewport = {
    scrollY: 321,
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: () => { throw new Error('remove gone'); },
    requestAnimationFrame: () => { throw new Error('raf gone'); },
  };
  const doc = {
    hidden: false,
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() { throw new Error('doc remove gone'); },
  };
  const stop = bindDashboardPlaceKeeping(viewport, doc, storage);
  listeners.get('scroll')();
  listeners.get('scroll')();
  assert.doesNotThrow(stop);
  assert.equal(loadDashboardPlace(storage).scrollY, 321);
});

test('16 one performance note per staff member per period', () => {
  const list = [
    note('F-1', 'Fake Staff', '2026-11'),
    note('F-2', ' fake  staff ', '2026-11'),
    note('F-3', 'Fake Staff', '2026-10'),
  ];
  const clean = normalizeStaffPerformanceNoteList(list);
  assert.equal(clean.length, 2);
  assert.equal(recordStaffPerformanceNote(clean, note('F-4', 'FAKE STAFF', '2026-10')).length, 2);
});

test('17 note text collapses whitespace, strips bidi/control, NFC-normalises', () => {
  const cleaned = normalizeStaffPerformanceNote(note('F-1', 'Fake\u202E  Staff\u200B', '2026-11', {
    strengths: 'Line one\nLine   two',
  }));
  assert.equal(cleaned.staff, 'Fake Staff');
  assert.equal(cleaned.strengths, 'Line one Line two');
  const decomposed = normalizeStaffPerformanceNote(note('F-2', 'Cafe\u0301 Fake', '2026-11'));
  assert.equal(decomposed.staff, 'Café Fake');
});

test('18 CSV cells are formula-injection safe', () => {
  const csv = staffPerformanceNoteCsv([note('F-1', '=Fake', '2026-11', {
    strengths: '+SUM(1,2)',
    areasToImprove: '@fake',
    reviewer: '-Fake',
  })]);
  assert.ok(csv.includes(`"'=Fake"`));
  assert.ok(csv.includes(`"'+SUM(1,2)"`));
  assert.ok(csv.includes(`"'@fake"`));
  assert.ok(csv.includes(`"'-Fake"`));
});

test('19 periods sort naturally: 2026-9 before 2026-10', () => {
  const sorted = staffPerformanceNotesSorted([
    note('F-1', 'Fake Staff', '2026-10'),
    note('F-2', 'Fake Staff', '2026-9'),
  ]);
  assert.deepEqual(sorted.map((n) => n.id), ['F-2', 'F-1']);
});

test('20 summary latest is the newest period, not the last name A-Z', () => {
  const summary = staffPerformanceNoteSummaryText([
    note('F-1', 'Zara Fake', '2026-09'),
    note('F-2', 'Ali Fake', '2026-11'),
  ]);
  assert.ok(summary.includes('Latest: Ali Fake, 2026-11'));
});

