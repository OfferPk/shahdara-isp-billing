// CSS Phase 4 G13cz — small sheets clip tail 26. Bulk row entry,
// duplicate grid, setup actions, collect list and plan group, import
// fields grid, tag card, inbox top actions, overdue text/actions and
// customer action group / compact controls gain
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

test('G13cz: bulk row/dup/setup/list/plan lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-row-entry'));
  assert.ok(wraps(bc, '.bc-dup-grid'));
  assert.ok(wraps(bc, '.qc-setup-actions'));
  assert.ok(wraps(bc, '.cs-list'));
  assert.ok(wraps(bc, '.cp-plan-group'));
});

test('G13cz: import fields grid and tag card wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  // The grid rule specifically; the not-included opacity rule stays bare.
  const i = ci.indexOf('.ci-fields { display: grid;');
  assert.ok(i >= 0 && ci.slice(i, ci.indexOf('}', i)).includes('overflow-wrap: anywhere'));
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '#nctTagModal .nct-tag-card'));
});

test('G13cz: inbox top actions and overdue lines wrap anywhere', () => {
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(wraps(inbox, '.easypaisa-top-actions'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.overdue-item-text'));
  assert.ok(wraps(sr, '.overdue-item-actions'));
});

test('G13cz: customer action group and compact controls wrap anywhere', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.cust-action-group'));
  assert.ok(wraps(ui, '.cust-compact .customer-card-controls'));
});

test('G13cz: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13cz clip tail 26: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz: +12 anywhere card/grid lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
