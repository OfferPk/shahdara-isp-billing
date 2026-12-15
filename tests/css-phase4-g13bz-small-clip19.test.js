// CSS Phase 4 G13bz — small sheets clip tail 19. Calendar/review/
// preview heads, row-info grids, import include label, wallet-review
// main, transaction main, profile field row, overdue header and the
// add-customer button gain overflow-wrap: anywhere so a long
// unbroken word wraps inside its row/button instead of pushing the
// card wide; anywhere (not break-word) so flex/grid min-content
// shrinks. Ellipsis/nowrap name/meta lines stay one-line by design.
// No new hex.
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

test('G13bz: bulk calendar/review heads and row info wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-cal-head'));
  assert.ok(wraps(bc, '.bc-review-head'));
  assert.ok(wraps(bc, '.bc-row-info'));
});

test('G13bz: import preview head and include label wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-preview-head'));
  assert.ok(wraps(ci, '.ci-include'));
});

test('G13bz: tag review head/row info and wallet-review main wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-review-head'));
  assert.ok(wraps(nct, '.nct-row-info'));
  assert.ok(wraps(strip(read('payments-inbox.css')), '.wallet-review-main'));
});

test('G13bz: transaction main, profile field row, overdue header, add-customer wrap anywhere', () => {
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-main'));
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-field-row'));
  assert.ok(wraps(strip(read('screen-router.css')), '.home-today-overdue-header'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '#customerPane #addCustomerButton'));
});

test('G13bz: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bz clip tail 19: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz: +12 anywhere head/info/button lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
