// CSS Phase 4 G13cw — small sheets clip tail 25. Bulk card, row
// badges, sheet list and date chips, import card and done actions,
// tag row entry, inbox form group, home metric cell, overdue info,
// customer action row and compact customer item gain
// overflow-wrap: anywhere so a long unbroken word wraps inside its
// container instead of pushing the card wide; anywhere (not
// break-word) so flex/grid min-content shrinks.
// Ellipsis/nowrap name/meta lines stay one-line by design. No new hex.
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
  return i >= 0 && css.slice(i, css.indexOf('}', i)).includes('overflow-wrap: ' + kind);
};

test('G13cw: bulk card/badges/list/chips wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '#bulkCollectModal .bulk-collect-card'));
  assert.ok(wraps(bc, '.bc-row-badges'));
  assert.ok(wraps(bc, '.bc-sheet-list'));
  assert.ok(wraps(bc, '.bc-date-chips'));
});

test('G13cw: import card/actions and tag row entry wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '#customerImportModal .ci-card'));
  assert.ok(wraps(ci, '.ci-done-actions'));
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-row-entry'));
});

test('G13cw: inbox form group and screen metric/overdue lines wrap anywhere', () => {
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(wraps(inbox, '.easypaisa-form .form-group'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.home-today-metric-cell'));
  assert.ok(wraps(sr, '.overdue-item-info'));
});

test('G13cw: customer action row and compact item wrap anywhere', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.cust-action-row'));
  assert.ok(wraps(ui, '.cust-compact .customer-item'));
});

test('G13cw: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13cw clip tail 25: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw: +12 anywhere modal/grid lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
