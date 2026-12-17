// CSS Phase 4 G14d2 — nav radius 2 (nav.css only). G14d1
// rode the first 24 exact radius literals; 50 literal px
// sites remained, 41 of them exact (6px, 16px, 4px ride
// --radius-6/16/4, each defined once in tokens.css and
// never redefined for dark). This slice rides the next 24
// in file order; 17 exact sites plus the nine without an
// exact token (20px, 11px, 30px, 9999px and the two
// top-corner shorthands) stay literal for the close slice.
// Circles (50%) are shapes, not scale steps, and stay.
// CRLF endings preserved. No new hex/token, no visual
// change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14d2-1: next 24 exact sites ride their radius tokens', () => {
  // Slice adds 6px x14, 16px x8, 4px x2 to the G14d1 counts;
  // G14d6 close adds the final 6/8/3 of the same steps.
  assert.equal(count(/border-radius:\s*var\(--radius-6\);/g), 32);
  assert.equal(count(/border-radius:\s*var\(--radius-16\);/g), 21);
  assert.equal(count(/border-radius:\s*var\(--radius-4\);/g), 9);
  assert.equal(count(/border-radius:\s*var\(--radius-9\);/g), 3);
});

test('G14d2-2: tokens are exact and defined once', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-4: 4px;', '--radius-6: 6px;',
    '--radius-16: 16px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G14d2-3: remaining literal radius census pinned exact', () => {
  const vals = [...css.matchAll(/border-radius\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => !v.includes('var('));
  const by = {};
  for (const v of vals) by[v] = (by[v] || 0) + 1;
  // G14d6 close rode the 17 exact sites plus 11px.
  assert.deepEqual(by, {
    // G14i5 re-pin: 20/30 steps named and ridden.
    '50%': 12, '9999px': 1,
  });
});

test('G14d2-4: slice selectors ride tokens', () => {
  for (const sel of ['.btn-conflict-action', '.quick-qty-btn',
    '.weather-preset-btn', '.fdt-allocation-modal',
    '.ont-diagnostics-modal', '.probe-status-pill',
    '.splitter-tree-modal', '.mobile-cleaver-modal']) {
    assert.match(css, new RegExp(sel.replace('.', '\\.') +
      ' \\{[^}]*border-radius: var\\(--radius-'), sel);
  }
});

test('G14d2-5: sheet fences unmoved — hex, flagged, CRLF', () => {
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
