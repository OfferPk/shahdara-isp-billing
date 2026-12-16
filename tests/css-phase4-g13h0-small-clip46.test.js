// CSS Phase 4 G13h0 — small sheets clip tail 46. The last
// break-word-only lines in the small lane upgrade to anywhere
// (the break-word fallback is kept) so a long unbroken word
// wraps inside its line. The G48a row-meta fence is the only
// break-word-only rule left, by design. No new hex.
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
  for (let j = css.indexOf(sel); j >= 0; j = css.indexOf(sel, j + 1)) {
    const body = css.slice(j, css.indexOf('}', j));
    if (body.includes('overflow-wrap: break-word; overflow-wrap: anywhere;'))
      return true;
  }
  return false;
};

test('G13h0: bulk search/total/setup lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  for (const sel of ['.bc-search-label', '.bc-total-line strong',
    '.qc-needs-setup p strong'])
    assert.ok(wraps(bc, sel), sel);
});

test('G13h0: field customer/receipt strong lines wrap anywhere', () => {
  const fv = strip(read('field-view.css'));
  for (const sel of ['.field-mode-customer-main strong',
    '.field-mode-receipt p strong'])
    assert.ok(wraps(fv, sel), sel);
});

test('G13h0: wallet review and summary short label wrap anywhere', () => {
  assert.ok(wraps(strip(read('payments-inbox.css')),
    '.wallet-review-main strong'));
  assert.ok(wraps(strip(read('payments-list.css')),
    '#transactionSummaryBar .tx-summary-label-short'));
});

test('G13h0: detail title wraps anywhere, row-meta fence stays', () => {
  assert.ok(wraps(strip(read('profile-ui.css')), '.detail-title-row h2'));
  const nct = strip(read('new-customer-tag.css'));
  // G48a fence: row meta stays break-word only.
  assert.ok(nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word;')); // G13o3: 0.78rem rides --text-rem-0-78
  assert.ok(!nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word; overflow-wrap: anywhere;'));
});

test('G13h0: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13h0 clip tail 46: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 427); // G13h0 clip tail 46: +8 anywhere final small lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
