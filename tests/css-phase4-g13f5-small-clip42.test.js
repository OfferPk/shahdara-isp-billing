// CSS Phase 4 G13f5 — small sheets clip tail 42. Label, meta,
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

test('G13f5: bulk/payments number and amount lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('bulk-collect.css')), '.bc-row-num'));
  assert.ok(wraps(strip(read('payments-inbox.css')), '.amount-val'));
});

test('G13f5: payments label/date/type/meta lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.easypaisa-kpi-card .kpi-label', '.col-date .date-primary',
    '.col-txnid .txnid-type', '.wallet-review-main span'])
    assert.ok(wraps(pi, sel), sel);
});

test('G13f5: profile error/warn lines wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  for (const sel of ['.profile-form-error:not([hidden])',
    '.contrib-warn.contrib-warn-error'])
    assert.ok(wraps(pu, sel), sel);
});

test('G13f5: screen value and ui hint/error lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('screen-router.css')), '.today-cell-val'));
  const uf = strip(read('ui-feedback.css'));
  for (const sel of ['.profile-save-hint', '.pf-error', '.qc-field-error'])
    assert.ok(wraps(uf, sel), sel);
});

test('G13f5: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13f5 clip tail 42: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
