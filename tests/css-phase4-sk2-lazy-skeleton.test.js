// CSS Phase 4 SK2: lazy-chunk skeleton + aria-busy wiring.
// Helper lives in lazy-telecom.js (static graph); sites: telecom Lab
// region skeleton, QA correctness buttons busy, voice mic busy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  showLazySkeleton,
  clearLazySkeleton,
  setLazyBusy,
  queueTelecomCharts,
  resetTelecomLoaderForTests
} from '../lazy-telecom.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const lazy = readFileSync(new URL('../lazy-telecom.js', import.meta.url), 'utf8');

class FakeEl {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.attrs = {};
    this.className = ''; this.style = {}; this.textContent = '';
    this.ownerDocument = null; this.parent = null;
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  prepend(c) { c.parent = this; this.children.unshift(c); return c; }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this);
    this.parent = null;
  }
  querySelector(sel) {
    if (sel === ':scope > .lazy-skeleton') {
      return this.children.find(c => c.className === 'lazy-skeleton') ?? null;
    }
    return null;
  }
}
function fakeDoc() {
  const doc = { createElement: (tag) => { const el = new FakeEl(tag); el.ownerDocument = doc; return el; } };
  return doc;
}
function fakeContainer() {
  const doc = fakeDoc();
  const el = new FakeEl('div'); el.ownerDocument = doc;
  return el;
}

test('showLazySkeleton adds status node with sr-only label and 3 bars, aria-busy set', () => {
  const c = fakeContainer();
  const node = showLazySkeleton(c);
  assert.ok(node);
  assert.equal(c.getAttribute('aria-busy'), 'true');
  assert.equal(node.getAttribute('role'), 'status');
  const sr = node.children.find(x => x.className === 'sr-only');
  assert.equal(sr.textContent, 'Loading…');
  const bars = node.children.filter(x => x.className === 'ds-skeleton');
  assert.equal(bars.length, 3);
  assert.ok(bars.every(b => b.getAttribute('aria-hidden') === 'true'));
});

test('showLazySkeleton is idempotent and clear removes node + busy', () => {
  const c = fakeContainer();
  showLazySkeleton(c);
  showLazySkeleton(c);
  assert.equal(c.children.filter(x => x.className === 'lazy-skeleton').length, 1);
  clearLazySkeleton(c);
  assert.equal(c.children.length, 0);
  assert.equal(c.getAttribute('aria-busy'), null);
  clearLazySkeleton(c); // second clear is a no-op
  clearLazySkeleton(null);
  assert.equal(showLazySkeleton(null), null);
  assert.equal(showLazySkeleton({}), null);
});

test('setLazyBusy toggles aria-busy and tolerates null', () => {
  const b = new FakeEl('button');
  setLazyBusy(b, true);
  assert.equal(b.getAttribute('aria-busy'), 'true');
  setLazyBusy(b, false);
  assert.equal(b.getAttribute('aria-busy'), null);
  setLazyBusy(null, true);
});

test('queueTelecomCharts shows skeleton while loading and clears after render', async () => {
  resetTelecomLoaderForTests();
  const region = fakeContainer();
  let resolveImport;
  const importer = () => new Promise(res => { resolveImport = res; });
  const env = {
    document: { querySelector: () => region },
    IntersectionObserver: undefined,
    requestIdleCallback: (cb) => cb(),
    importer
  };
  queueTelecomCharts({}, new Date(), {}, env);
  await new Promise(r => setImmediate(r));
  assert.equal(region.getAttribute('aria-busy'), 'true');
  assert.ok(region.querySelector(':scope > .lazy-skeleton'));
  let rendered = false;
  resolveImport({ renderTelecomCharts: () => { rendered = true; } });
  for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
  assert.equal(rendered, true);
  assert.equal(region.getAttribute('aria-busy'), null);
  assert.equal(region.querySelector(':scope > .lazy-skeleton'), null);
});

test('app.js wires busy state at voice + QA lazy sites, error paths unchanged', () => {
  assert.match(app, /import \{ queueTelecomCharts, setLazyBusy \} from '\.\/lazy-telecom\.js';/);
  assert.match(app, /setLazyBusy\(voiceMicBtn, true\);/);
  assert.match(app, /setLazyBusy\(voiceMicBtn, false\);/);
  assert.match(app, /setLazyBusy\(openCorrectnessBtn, true\);/);
  assert.match(app, /setLazyBusy\(mobileMoreCorrectnessBtn, true\);/);
  assert.match(app, /toast\(QA_LOAD_FAILED_MESSAGE\)/);
  // No nav-language.js touch in this slice (content lane owns it).
  assert.doesNotMatch(lazy, /nav-language/);
});
