// CSS Phase 4 G14d1 — nav radius (nav.css only). The nav
// final audit (G14c6) pinned 74 literal border-radius px
// sites. Sixty-five carry an exact named token — 4px, 6px,
// 9px and 16px ride --radius-4/6/9/16, each defined once
// in tokens.css and never redefined for dark — so every
// computed corner is identical in both themes. This slice
// rides the first 24 in file order; 41 exact sites plus
// the nine without an exact token (20px, 11px, 30px,
// 9999px and the two top-corner shorthands) stay literal
// for the next slices. Circles (50%) are shapes, not
// scale steps, and stay. CRLF endings preserved. No new
// hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14d1-1: first 24 exact sites ride their radius tokens', () => {
  assert.equal(count(/border-radius:\s*var\(--radius-9\);/g), 3);
  assert.equal(count(/border-radius:\s*var\(--radius-16\);/g), 21); // G14d2 +8, G14d6 +8
  assert.equal(count(/border-radius:\s*var\(--radius-6\);/g), 32); // G14d2 +14, G14d6 +6
  assert.equal(count(/border-radius:\s*var\(--radius-4\);/g), 9); // G14d2 +2, G14d6 +3
  // The 9px step is exhausted in this sheet.
  assert.equal(count(/border-radius:\s*9px;/g), 0);
});

test('G14d1-2: tokens are exact and defined once', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-4: 4px;', '--radius-6: 6px;',
    '--radius-9: 9px;', '--radius-16: 16px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G14d1-3: remaining literal radius census pinned exact', () => {
  const vals = [...css.matchAll(/border-radius\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => !v.includes('var('));
  const by = {};
  for (const v of vals) by[v] = (by[v] || 0) + 1;
  assert.deepEqual(by, {
    // G14i5 re-pin: 20/30 steps named --radius-20/30 and
    // ridden; only percentage and pill stay literal.
    '50%': 12, '9999px': 1,
  });
});

test('G14d1-4: slice selectors ride tokens, tail stays', () => {
  for (const sel of ['.nav-drawer-close', '.shortcuts-modal-card',
    '.command-palette-dialog', '.palette-type-tag', '.queue-modal',
    '.enrollment-wizard-modal', '.conflict-amount-pill']) {
    assert.match(css, new RegExp(sel.replace('.', '\\.') +
      ' \\{[^}]*border-radius: var\\(--radius-'), sel);
  }
});

test('G14d1-5: sheet fences unmoved — hex, flagged, CRLF', () => {
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
