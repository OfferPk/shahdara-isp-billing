// CSS Phase 4 G13m5 — tokens small px-leading.
// G13m2 named the unitless small-sheet line-heights and left the
// 7 px absolutes in payments-list (15/16/17/18px table-row
// heights) literal, because a plain px name would collide with
// the unitless scale spelling (--leading-1-5 is 1.5, not 15px).
// Those exact values are now named --leading-px-* — a distinct
// spelling that can never be read as the unitless scale —
// defined once in tokens.css, never redefined for dark, and all
// 7 sites ride their token at the identical value. Visual no-op
// in both themes; no new hex, parity untouched.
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

const SCALE = { '--leading-px-15': '15px', '--leading-px-16': '16px',
  '--leading-px-17': '17px', '--leading-px-18': '18px' };

test('G13m5-1: px leading scale defined once at exact values, never redefined', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    const defs = [...tokens.matchAll(new RegExp(name.replace(/-/g, '\\-') + ':\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name + ' defined once');
    assert.equal(defs[0][1].trim(), value, name + ' value');
  }
});

test('G13m5-2: px spelling never collides with the unitless scale', () => {
  // --leading-1-5 stays the unitless 1.5; --leading-px-15 is 15px.
  assert.ok(tokens.includes('--leading-1-5: 1.5;'));
  assert.ok(tokens.includes('--leading-px-15: 15px;'));
  assert.ok(!/--leading-15\s*:/.test(tokens), 'no bare --leading-15');
  assert.ok(!/--leading-16\s*:/.test(tokens), 'no bare --leading-16');
  assert.ok(!/--leading-17\s*:/.test(tokens), 'no bare --leading-17');
  assert.ok(!/--leading-18\s*:/.test(tokens), 'no bare --leading-18');
});

test('G13m5-3: no px line-height literal remains in any small sheet', () => {
  for (const [f, css] of Object.entries(sheets)) {
    assert.ok(!/line-height:\s*[0-9.]+px/.test(css), f + ' longhand');
    assert.ok(!/font:[^;}]*\/[0-9.]+px/.test(css), f + ' shorthand');
  }
});

test('G13m5-4: all 7 sites ride px leading tokens, per-value census', () => {
  const css = sheets['payments-list.css'];
  const want = { 15: 1, 16: 1, 17: 2, 18: 3 };
  let total = 0;
  for (const [v, n] of Object.entries(want)) {
    const got = (css.match(new RegExp('var\\(--leading-px-' + v + '\\)', 'g')) || []).length;
    assert.equal(got, n, 'px-' + v);
    total += got;
  }
  assert.equal(total, 7);
  for (const [f, other] of Object.entries(sheets)) {
    if (f === 'payments-list.css') continue;
    assert.ok(!other.includes('--leading-px-'), f + ' rides none');
  }
});

test('G13m5-5: sample sites keep selector and companions, only leading spelling moves', () => {
  const css = sheets['payments-list.css'];
  assert.ok(css.includes('.tx-side .transaction-amount { line-height: var(--leading-px-18); }'));
  assert.ok(css.includes('.tx-side .tx-status-chip { min-height: 0; line-height: var(--leading-px-16); }'));
  assert.ok(css.includes('.tx-main .transaction-customer, .tx-sub { line-height: var(--leading-px-17); font-size: var(--text-tab); }'));
  assert.ok(css.includes('.tx-side .tx-status-chip { line-height: var(--leading-px-15); }'));
});
