// CSS Phase 4 G13bs — small sheets clip tail 17. Remaining
// bulk save/sheet/setup, tag apply, transaction row, shell-empty,
// filter-jump, wallet-review and profile/payment action lines gain
// overflow-wrap: anywhere so a long unbroken word wraps inside
// its button/row instead of pushing the card wide; anywhere (not
// break-word) so flex/grid min-content shrinks. Ellipsis/nowrap
// lines (pkr-note chips, profile/toast action buttons) stay
// one-line by design. No new hex.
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

test('G13bs: bulk duplicate, save, sheet-option and setup-apply wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.primary-button.qc-duplicate-proceed'));
  assert.ok(wraps(bc, '#bulkCollectSaveBtn'));
  assert.ok(wraps(bc, '.bc-sheet-option'));
  assert.ok(wraps(bc, '.cs-apply'));
});

test('G13bs: tag apply and transaction row wrap anywhere', () => {
  assert.ok(wraps(strip(read('new-customer-tag.css')), '#nctTagApplyBtn'));
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-compact > button.tx-row:not([hidden])'));
});

test('G13bs: shell-empty action and filter-jump wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.shell-empty-state .shell-empty-action'));
  assert.ok(wraps(sr, 'body.sr-screen-mode .sr-filter-jump'));
});

test('G13bs: wallet-review rows and profile/payment actions wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.wallet-review-heading'));
  assert.ok(wraps(pi, '.wallet-review-row'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '#saveMohallaButton:not([hidden]), #cancelProfileEditButton:not([hidden])'));
  assert.ok(wraps(ui, '.payment-form button.primary-button[type="submit"]:not([hidden])'));
});

test('G13bs: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bs clip tail 17: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs: +12 anywhere action/row lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
