// CSS Phase 4 G13m2 — tokens small leading.
// The small sheets carried 16 unitless line-height literals
// (9 longhand + 7 inside `font:` shorthands) across 6 sheets,
// values 0 / 1 / 1.15 / 1.2 / 1.25 / 1.3 / 1.4 / 1.5, with no
// leading token anywhere in tokens.css. Those exact values are
// now named --leading-* on the space half-step pattern
// (1-25 = 1.25), defined once and never redefined for dark, and
// every site rides its token at the identical value — visual
// no-op in both themes. The 7 px line-heights in payments-list
// (15/16/17/18px table-row absolutes) stayed literal here; G13m5
// named them --leading-px-* (distinct spelling, no collision
// with the unitless scale) and they ride tokens now. No new
// hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const sheets = Object.fromEntries(SMALL.map((f) => [f, strip(read(f))]));
const tokens = strip(read('tokens.css'));

const SCALE = { '--leading-0': '0', '--leading-1': '1',
  '--leading-1-15': '1.15', '--leading-1-2': '1.2',
  '--leading-1-25': '1.25', '--leading-1-3': '1.3',
  '--leading-1-4': '1.4', '--leading-1-5': '1.5' };

test('G13m2-1: leading scale defined once at exact values, never redefined', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    const defs = [...tokens.matchAll(new RegExp(name.replace(/-/g, '\\-') + ':\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name + ' defined once');
    assert.equal(defs[0][1].trim(), value, name + ' value');
  }
});

test('G13m2-2: no unitless line-height literal remains in any small sheet', () => {
  for (const [f, css] of Object.entries(sheets)) {
    assert.ok(!/line-height:\s*[0-9.]+\s*[;}]/.test(css), f + ' longhand');
    assert.ok(!/font:[^;}]*\/[0-9]/.test(css), f + ' shorthand');
  }
});

test('G13m2-3: all 17 sites ride leading tokens, per-sheet census', () => {
  const want = { 'bulk-collect.css': 1, 'customer-import.css': 1,
    'field-view.css': 0, 'new-customer-tag.css': 0,
    'payments-inbox.css': 2, 'payments-list.css': 1,
    'profile-ui.css': 3, 'screen-router.css': 3, 'ui-feedback.css': 7 };
  let total = 0;
  for (const [f, css] of Object.entries(sheets)) {
    const n = (css.match(/var\(--leading-[0-9-]+\)/g) || []).length;
    assert.equal(n, want[f], f);
    total += n;
  }
  assert.equal(total, 18); // named-bug recovery count leading +1
});

test('G13m2-4: px line-heights ride --leading-px-* tokens (G13m5)', () => {
  // G13m5: the 7 payments-list px absolutes now ride exact-value
  // --leading-px-* tokens; no px literal remains in any small sheet.
  for (const [f, css] of Object.entries(sheets)) {
    const n = (css.match(/line-height:\s*[0-9.]+px/g) || []).length;
    assert.equal(n, 0, f);
  }
});

test('G13m2-5: sample sites keep size/weight, only leading spelling moves', () => {
  assert.ok(sheets['ui-feedback.css'].includes(
    'font: 800 var(--text-px-18)/var(--leading-1-25) var(--font-sans)', 'G13m9 exact px token'));
  assert.ok(sheets['screen-router.css'].includes(
    'font: 800 var(--text-px-22)/var(--leading-1-15) var(--font-sans)', 'G13m9 exact px token'));
  assert.ok(sheets['profile-ui.css'].includes('line-height: var(--leading-0);'));
  // G14e8 re-pin: the sample stack now rides --font-mono
  // (exact same stack); size/weight/leading unmoved.
  assert.ok(sheets['customer-import.css'].includes(
    'font: 500 var(--text-px-15)/var(--leading-1-5) var(--font-mono)'));
});
