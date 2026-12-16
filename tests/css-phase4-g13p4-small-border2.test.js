// CSS Phase 4 G13p4 — small border widths, second slice
// (customer-import.css + new-customer-tag.css +
// payments-list.css only). Census at base: 83 literal 1px
// border shorthands left across the seven remaining small
// sheets after G13p1. --border-width holds exactly 1px,
// defined once in tokens.css and never redefined for dark,
// so this bounded slice — all 11 customer-import sites, all
// 8 new-customer-tag sites and all 5 payments-list sites —
// rides it at the identical value. The other four sheets
// (59 sites) and the 2/4px accents stay literal for later
// slices — not approximated. No new hex/token, no visual
// change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const ci = strip(read('customer-import.css'));
const nct = strip(read('new-customer-tag.css'));
const pl = strip(read('payments-list.css'));
const tokens = strip(read('tokens.css'));
const widths = (css) => [...css.matchAll(
  /border(?:-(?:top|right|bottom|left))?\s*:\s*([0-9.]+px|var\(--border-width[^)]*\))/g)]
  .map((m) => m[1]);

test('G13p4-1: customer-import census — 11 token, no literal 1px', () => {
  const w = widths(ci);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 11);
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13p4-2: new-customer-tag census — 8 token, accent stays', () => {
  const w = widths(nct);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 8);
  assert.equal(w.filter((v) => v === '1px').length, 0);
  assert.ok(w.includes('var(--border-width-2)')); // G13q8: accent rides exact token
});

test('G13p4-3: payments-list census — 5 token, no literal 1px', () => {
  const w = widths(pl);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 5);
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13p4-4: token defined once at exactly 1px, samples ride it', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
  assert.ok(ci.includes('border: var(--border-width) solid var(--line);'));
  assert.ok(ci.includes('.ci-chip, .bog-chip { border: var(--border-width) solid currentColor; }'));
  assert.ok(nct.includes('border-top: var(--border-width) solid var(--line);'));
  assert.ok(nct.includes('.nct-badge, .nct-status, .nct-count { border: var(--border-width) solid CanvasText; }'));
  assert.ok(pl.includes('.tx-method-chip, .tx-status-chip { border: var(--border-width) solid CanvasText; }'));
});

test('G13p4-5: important census unmoved in the three sheets', () => {
  assert.equal((ci.match(/!important/g) || []).length, 0);
  assert.equal((nct.match(/!important/g) || []).length, 0);
  assert.equal((pl.match(/!important/g) || []).length, 2);
});
