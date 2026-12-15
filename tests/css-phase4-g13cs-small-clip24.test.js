// CSS Phase 4 G13cs — small sheets clip tail 24. Bulk settings grid
// and review list, import step and baqaya fields, tag row badges,
// inbox KPI grid/card, compact transaction card, profile category
// grid, screen header, home metrics grid and toast body gain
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

test('G13cs: bulk settings/review and import step/fields wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-settings'));
  assert.ok(wraps(bc, '.bc-review-list'));
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-step'));
  assert.ok(wraps(ci, '.bog-fields'));
});

test('G13cs: tag badges and inbox KPI grid/card wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-row-badges'));
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(wraps(inbox, '.easypaisa-kpi-grid'));
  assert.ok(wraps(inbox, '.easypaisa-kpi-card'));
});

test('G13cs: filter actions, profile grid and screen/home grids wrap anywhere', () => {
  const list = strip(read('payments-list.css'));
  assert.ok(wraps(list, '#transactionsList .transaction-card.tx-compact'));
  const profile = strip(read('profile-ui.css'));
  assert.ok(wraps(profile, '.profile-more-actions-category-grid'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.sr-screen-header'));
  assert.ok(wraps(sr, '.home-today-metrics-grid'));
});

test('G13cs: toast body wraps anywhere', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.tsx-body'));
});

test('G13cs: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13cs clip tail 24: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs: +12 anywhere modal/grid lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
