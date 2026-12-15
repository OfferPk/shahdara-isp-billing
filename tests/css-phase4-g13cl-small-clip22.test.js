// CSS Phase 4 G13cl — small sheets clip tail 22. Search blocks,
// pick/import/baqaya/tag lists, inbox import content, wallet review
// group, transaction list/day rows, profile complaints list and
// empty-month rows gain overflow-wrap: anywhere so a long unbroken
// word wraps inside its container instead of pushing the card wide;
// anywhere (not break-word) so flex/grid min-content shrinks.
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

test('G13cl: bulk search and pick list wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-search'));
  assert.ok(wraps(bc, '\n.bc-pick-list')); // base rule, not the modal-scoped flex rule above it
});

test('G13cl: import and baqaya row lists wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-rows'));
  assert.ok(wraps(ci, '.bog-rows'));
});

test('G13cl: tag search/pick list and inbox import/wallet group wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-search'));
  assert.ok(wraps(nct, '.nct-pick-list'));
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(wraps(inbox, '.easypaisa-import-content'));
  assert.ok(wraps(inbox, '.wallet-review-group'));
});

test('G13cl: transaction list/day rows and profile lists wrap anywhere', () => {
  const list = strip(read('payments-list.css'));
  assert.ok(wraps(list, '#transactionsList'));
  assert.ok(wraps(list, '.tx-day-rows'));
  const profile = strip(read('profile-ui.css'));
  assert.ok(wraps(profile, '.profile-complaints-list'));
  assert.ok(wraps(profile, '.empty-month-rows'));
});

test('G13cl: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13cl clip tail 22: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl: +12 anywhere search/list/action lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
