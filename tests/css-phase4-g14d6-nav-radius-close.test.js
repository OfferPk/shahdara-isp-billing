// CSS Phase 4 G14d6 — nav radius close (nav.css only).
// G14d1+G14d2 rode 48 exact radius literals, leaving 17
// exact sites (16px, 6px, 4px) plus one 11px site. The
// tokens lane has since named --radius-11 at exactly
// 11px, so this close slice rides all 18 remaining
// exact sites: 16px x8, 6px x6, 4px x3, 11px x1, each
// token defined once in tokens.css and never redefined
// for dark. Only no-token geometry stays literal (20px,
// the two top-corner shorthands, 30px, 9999px) plus the
// 50% circles, which are shapes, not scale steps. CRLF
// endings preserved. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14d6-1: final 18 exact sites ride their radius tokens', () => {
  assert.equal(count(/border-radius:\s*var\(--radius-16\);/g), 21);
  assert.equal(count(/border-radius:\s*var\(--radius-6\);/g), 32);
  assert.equal(count(/border-radius:\s*var\(--radius-4\);/g), 9);
  assert.equal(count(/border-radius:\s*var\(--radius-11\);/g), 2); // topbar-icons rounded square
  assert.equal(count(/border-radius:\s*var\(--radius-9\);/g), 3);
});

test('G14d6-2: tokens are exact and defined once', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-4: 4px;', '--radius-6: 6px;',
    '--radius-11: 11px;', '--radius-16: 16px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G14d6-3: remaining literal radius census pinned exact', () => {
  const vals = [...css.matchAll(/border-radius\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => !v.includes('var('));
  const by = {};
  for (const v of vals) by[v] = (by[v] || 0) + 1;
  // Radius lane CLOSED for exact steps: no 4/6/9/11/16px
  // literal remains; the tail has no exact token.
  assert.deepEqual(by, { '50%': 12, '9999px': 1 }); // G14i5
});

test('G14d6-4: close-slice selectors ride tokens', () => {
  for (const sel of ['.nav-drawer-toggle', '.mobile-olts-modal',
    '.pending-actions-modal', '.pwa-status-dialog',
    '.pending-area-tag', '.method-tag', '.qc-proof-img',
    '.nav-log-item']) {
    assert.match(css, new RegExp(sel.replace('.', '\\.') +
      ' \\{[^}]*border-radius: var\\(--radius-'), sel);
  }
});

test('G14d6-5: sheet fences unmoved — hex, flagged, CRLF', () => {
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  // G14e0 re-pin: profile sheet rides --z-1055.
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads // G14e9 re-pin: 24 colour-mix token reads
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
