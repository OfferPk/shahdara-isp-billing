// CSS Phase 4 G13dh — small sheets clip tail 28. Quick-collect
// cards, filter search group, transaction actions, profile phone
// field, shell empty state, home-today card/title, toast grid,
// payment form grid, pane heading and compact card heading gain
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

test('G13dh: quick-collect cards wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '#quickCollectModal .quick-collect-card'));
  assert.ok(wraps(bc, '#quickCollectModal .qc-customer-card'));
});

test('G13dh: filter search and transaction actions wrap anywhere', () => {
  assert.ok(wraps(strip(read('payments-inbox.css')), '.filter-search-group'));
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-details .transaction-actions'));
});

test('G13dh: profile phone field wraps anywhere', () => {
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-top-phone-row .profile-field'));
});

test('G13dh: shell empty, home-today, toast, form and headings wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.shell-empty-state'));
  assert.ok(wraps(sr, '.home-today-card'));
  assert.ok(wraps(sr, '.home-today-title-wrap'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.tsx-stack > .tsx, .tsx-stack > #toast'));
  assert.ok(wraps(ui, '.payment-form .form-grid'));
  assert.ok(wraps(ui, '#customerPane .pane-heading'));
  assert.ok(wraps(ui, '.cust-compact .customer-card-heading'));
});

test('G13dh: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dh clip tail 28: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh: +12 anywhere container lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
