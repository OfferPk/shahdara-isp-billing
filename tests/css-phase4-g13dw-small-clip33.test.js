// CSS Phase 4 G13dw — small sheets clip tail 33. Review method
// and bulk modal, import and setup modals, transaction delete
// line, proof
// thumb and profile form group, inventory card and subtitle, and
// confirm / bill-first / add-customer containers gain
// overflow-wrap: anywhere so a long unbroken word wraps inside
// its line instead of pushing the card wide; anywhere (not
// break-word) so flex/grid min-content shrinks. Ellipsis/nowrap
// name/meta lines stay one-line by design. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;
const wraps = (css, sel, kind = 'anywhere') => {
  const i = css.indexOf(sel + ' {');
  const j = i >= 0 ? i : css.indexOf(sel + '{');
  return j >= 0 && css.slice(j, css.indexOf('}', j)).includes('overflow-wrap: ' + kind);
};

test('G13dw: review method and bulk modal wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-review-method'));
  assert.ok(wraps(bc, '#bulkCollectModal.bulk-collect-modal'));
});

test('G13dw: import/setup modals and delete line wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '#customerImportModal.customer-import-modal'));
  assert.ok(wraps(ci, '#bulkSetupModal.bulk-setup-modal'));
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-details .delete-payment'));
});

test('G13dw: proof thumb and profile form group wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.proof-thumb-button'));
  assert.ok(wraps(pu, '.profile-form-group'));
});

test('G13dw: inventory card, subtitle and ui containers wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(sr.includes('#expensesView .table-card:has(#expenseForm) { display: flex; flex-direction: column; overflow-wrap: anywhere; }'));
  assert.ok(wraps(sr, '.sr-screen-subtitle'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.app-confirm'));
  assert.ok(wraps(ui, '.customer-profile-card > .profile-bill-first'));
  assert.ok(wraps(ui, '#addCustomerDialog'));
});

test('G13dw: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dw clip tail 33: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
