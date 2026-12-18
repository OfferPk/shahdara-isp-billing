// CSS Phase 4 G13q3 — small border widths, fourth slice
// (payments-inbox.css + screen-router.css only). Census at
// base: 38 literal 1px border sites left across the last two
// small sheets after G13p8. --border-width holds exactly 1px,
// defined once in tokens.css and never redefined for dark,
// so all 19 payments-inbox sites and all 19 screen-router
// sites ride it at the identical value — closing the small
// sheets border lane. The 5px accent edges stay literal —
// not approximated. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const inbox = strip(read('payments-inbox.css'));
const router = strip(read('screen-router.css'));
const tokens = strip(read('tokens.css'));
const widths = (css) => [...css.matchAll(
  /border(?:-(?:top|right|bottom|left))?\s*:\s*([0-9.]+px|var\(--border-width\))/g)]
  .map((m) => m[1]);

test('G13q3-1: payments-inbox census — 19 token, no literal 1px', () => {
  const w = widths(inbox);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 19);
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13q3-2: screen-router census — 19 token, no literal 1px', () => {
  const w = widths(router);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 19);
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13q3-3: accent widths ride their exact token (G13r2)', () => {
  // G13r2: --border-width-5 now holds exactly 5px (G13r0), so
  // the three accent edges ride it; no literal remains.
  assert.equal(widths(inbox).filter((v) => v === '5px').length, 0);
  assert.equal((inbox.match(/border-inline-start: var\(--border-width-5\) solid/g) || []).length, 3);
});

test('G13q3-4: token defined once at exactly 1px, samples ride it', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
  assert.ok(inbox.includes('.easypaisa-kpi-card {'));
  assert.ok(inbox.includes('.badge, .matched-cust-badge, .col-txnid .txnid-badge { border: var(--border-width) solid CanvasText; }'));
  assert.ok(router.includes('.overdue-collect-link { border: var(--border-width) solid CanvasText; }'));
  assert.ok(router.includes('border-top: var(--border-width) dashed var(--line);'));
});

test('G13q3-5: important census unmoved in the two sheets', () => {
  assert.equal((inbox.match(/!important/g) || []).length, 1);
  assert.equal((router.match(/!important/g) || []).length, 16);
});
