// CSS Phase 4 G13bv — small sheets clip tail 18. Remaining
// quick-collect/duplicate/setup rows, import row heads, tag toggle/row,
// empty-state actions, profile name/empty-month rows, screen title row
// and density toggle gain overflow-wrap: anywhere so a long unbroken
// word wraps inside its row/button instead of pushing the card wide;
// anywhere (not break-word) so flex/grid min-content shrinks.
// Ellipsis/nowrap lines (empty-month label, chips) stay one-line by
// design. No new hex.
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

test('G13bv: quick-collect, duplicate-heading and setup rows wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.qc-one-screen-top-row'));
  assert.ok(wraps(bc, '.bc-dup-heading'));
  assert.ok(wraps(bc, '.cs-row'));
});

test('G13bv: import row heads wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-row-top'));
  assert.ok(wraps(ci, '.bog-row-top'));
});

test('G13bv: tag toggle/row and empty-state actions wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-view-toggle'));
  assert.ok(wraps(nct, '.nct-row'));
  assert.ok(wraps(strip(read('payments-inbox.css')), '.easypaisa-empty-state .empty-actions'));
});

test('G13bv: profile rows, screen title row and density toggle wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.profile-name-row'));
  assert.ok(wraps(pu, '.empty-month-row'));
  assert.ok(wraps(strip(read('screen-router.css')), '.sr-title-row'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '.cust-density-toggle:not([hidden])'));
});

test('G13bv: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bv clip tail 18: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv: +12 anywhere row/toggle lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
