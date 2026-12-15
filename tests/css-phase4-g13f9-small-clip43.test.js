// CSS Phase 4 G13f9 — small sheets clip tail 43. Label, meta,
// value and error lines upgrade from break-word to anywhere
// (the break-word fallback is kept) so a long unbroken word
// wraps inside its line and flex/grid min-content shrinks.
// Ellipsis/nowrap name/meta lines and the G48a prose-meta
// fence stay as they are. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;
const wraps = (css, sel) => {
  // a dark-theme twin may precede the base rule; check every occurrence
  for (let j = css.indexOf(sel); j >= 0; j = css.indexOf(sel, j + 1)) {
    const body = css.slice(j, css.indexOf('}', j));
    if (body.includes('overflow-wrap: break-word; overflow-wrap: anywhere;'))
      return true;
  }
  return false;
};

test('G13f9: bulk label/badge lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  for (const sel of ['.bc-dup-flag', '.bc-badge-added'])
    assert.ok(wraps(bc, sel), sel);
});

test('G13f9: import chip lines wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  for (const sel of ['.ci-chip-ok', '.ci-chip-warn', '.bog-chip-free'])
    assert.ok(wraps(ci, sel), sel);
});

test('G13f9: payments value/badge/label lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.fee-val', '.col-party .phone-num', '.badge-received',
    '.matched-cust-badge', '.easypaisa-form label'])
    assert.ok(wraps(pi, sel), sel);
});

test('G13f9: ui field label and overdue amount lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('ui-feedback.css')), '.payment-form .form-grid .field-label'));
  assert.ok(wraps(strip(read('screen-router.css')), '.overdue-item-amount'));
});

test('G13f9: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13f9 clip tail 43: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
