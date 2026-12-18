// CSS Phase 4 G13p1 — small border widths (bulk-collect.css +
// field-view.css only). Census at base: 105 literal 1px border
// shorthands across the nine small sheets, none riding the
// token. --border-width holds exactly 1px, defined once in
// tokens.css and never redefined for dark, so the bounded
// first slice — all 20 bulk-collect sites plus both field-view
// sites — rides it at the identical value. The other seven
// sheets (83 sites) and the 1.5/2/4/5px accents stay literal
// for later slices — not approximated. No new hex/token, no
// visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const bulk = strip(read('bulk-collect.css'));
const field = strip(read('field-view.css'));
const tokens = strip(read('tokens.css'));
const widths = (css) => [...css.matchAll(
  /border(?:-(?:top|right|bottom|left))?\s*:\s*([0-9.]+px|var\(--border-width[^)]*\))/g)]
  .map((m) => m[1]);

test('G13p1-1: bulk census — 20 token, no literal 1px left', () => {
  const w = widths(bulk);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 20);
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13p1-2: field census — 2 token, accent stays literal', () => {
  const w = widths(field);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 2);
  assert.equal(w.filter((v) => v === '1px').length, 0);
  assert.ok(w.some((v) => v !== 'var(--border-width)'));
});

test('G13p1-3: token defined once at exactly 1px, never dark', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13p1-4: converted sample sites ride the token', () => {
  assert.ok(bulk.includes('border: var(--border-width) solid var(--ds-border);'));
  assert.ok(bulk.includes('border-top: var(--border-width) solid var(--line);'));
  assert.ok(bulk.includes('.bc-badge { border: var(--border-width) solid CanvasText; }'));
  assert.ok(field.includes('border: var(--border-width) solid var(--line);'));
  assert.ok(field.includes('.field-view-outcome-btn { border: var(--border-width) solid CanvasText; }'));
});

test('G13p1-5: important census unmoved in both sheets', () => {
  assert.equal((bulk.match(/!important/g) || []).length, 5); // QC contrast title flag
  assert.equal((field.match(/!important/g) || []).length, 0);
});
