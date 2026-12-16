// CSS Phase 4 G13r9 - tokens dashboard tail.
// Dashboard tail census left five literal values with no
// exact token: two off-scale font sizes, two unitless
// line-heights and the sticky table-head z step. This slice
// names those exact rendered values in tokens.css, defined
// once in :root and never redefined for dark, so the
// dashboard lane can ride them at identical values in its
// own consumer slice. Naming only: no consumer sheet
// changes here, no visual change, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dashboard = strip(read('dashboard.css'));

const TAIL = {
  '--text-px-14-5': '14.5px',
  '--text-px-15-5': '15.5px',
  '--leading-1-35': '1.35',
  '--leading-1-55': '1.55',
  '--z-1': '1',
};

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13r9-1: dashboard tail tokens defined once at exact values', () => {
  for (const [name, value] of Object.entries(TAIL)) {
    assert.deepEqual(defsOf(name), [value], name);
  }
});

test('G13r9-2: tail tokens sit in :root before any dark block', () => {
  const dark = tokens.indexOf('[data-theme="dark"]');
  assert.ok(dark > -1);
  for (const name of Object.keys(TAIL)) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > -1 && at < dark, name);
  }
});

test('G13r9-3: dashboard rides the tokens at the exact values', () => {
  // G13s2 consumer slice: the literals are gone, the token
  // sites carry the same counts (font sizes once each, the
  // larger under its important flag, smaller line-height
  // twice, larger once, z step once).
  assert.equal(dashboard.split('font-size: 14.5px;').length - 1, 0);
  assert.equal(dashboard.split('font-size: 15.5px !important;').length - 1, 0);
  assert.equal(dashboard.split('line-height: 1.35;').length - 1, 0);
  assert.equal(dashboard.split('line-height: 1.55;').length - 1, 0);
  assert.equal(dashboard.split('z-index: 1;').length - 1, 0);
  assert.equal(dashboard.split('font-size: var(--text-px-14-5);').length - 1, 1);
  assert.equal(dashboard.split('font-size: var(--text-px-15-5) !important;').length - 1, 1);
  assert.equal(dashboard.split('line-height: var(--leading-1-35);').length - 1, 2);
  assert.equal(dashboard.split('line-height: var(--leading-1-55);').length - 1, 1);
  assert.equal(dashboard.split('z-index: var(--z-1);').length - 1, 1);
});

test('G13r9-4: tail tokens sit inside their existing families', () => {
  const at = (name) => tokens.indexOf(name + ':');
  assert.ok(at('--leading-1-3') < at('--leading-1-35'));
  assert.ok(at('--leading-1-35') < at('--leading-1-4'));
  assert.ok(at('--leading-1-5') < at('--leading-1-55'));
  assert.ok(at('--text-px-12-5') < at('--text-px-14-5'));
  assert.ok(at('--text-px-14-5') < at('--text-px-15'));
  assert.ok(at('--text-px-15') < at('--text-px-15-5'));
  assert.ok(at('--text-px-15-5') < at('--text-px-17'));
  assert.ok(at('--z-1') < at('--z-2'));
});

test('G13r9-5: only dashboard rides the tail tokens', () => {
  // G13s2: dashboard is the sole consumer; the other sheets
  // still ride none of the tail tokens. G13t1: nav now rides
  // --leading-1-35 for its one longhand; the rest stay unridden.
  for (const f of ['components.css', 'styles.css']) {
    const css = strip(read(f));
    for (const name of Object.keys(TAIL)) {
      assert.ok(!css.includes('var(' + name + ')'), f + ' ' + name);
    }
  }
  const nav = strip(read('nav.css'));
  for (const name of Object.keys(TAIL)) {
    if (name === '--leading-1-35') continue; // G13t1
    assert.ok(!nav.includes('var(' + name + ')'), 'nav.css ' + name);
  }
  assert.equal((nav.match(/line-height: var\(--leading-1-35\);/g) || []).length, 1); // G13t1
});
