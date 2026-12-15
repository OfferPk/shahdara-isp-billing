// CSS Phase 4 G13co — small sheets clip tail 23. Bulk footer and
// duplicate actions, import done list and baqaya row, tag review
// list, inbox shell and wallet review, profile more-actions grid,
// screen header actions, home overdue list, toast actions and the
// confirm head gain overflow-wrap: anywhere so a long unbroken word
// wraps inside its container instead of pushing the card wide;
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

test('G13co: bulk footer/duplicate actions and import lists wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-footer'));
  assert.ok(wraps(bc, '.bc-dup-actions'));
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-done-list'));
  assert.ok(wraps(ci, '.bog-row'));
});

test('G13co: tag review list and inbox shell/wallet review wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-review-list'));
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(wraps(inbox, '.easypaisa-inbox-shell'));
  assert.ok(wraps(inbox, '.easypaisa-wallet-review'));
});

test('G13co: profile actions grid and screen/home lists wrap anywhere', () => {
  const profile = strip(read('profile-ui.css'));
  assert.ok(wraps(profile, '.profile-more-actions-grid'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.sr-header-actions'));
  assert.ok(wraps(sr, '.home-top-overdue-list'));
});

test('G13co: toast actions and confirm head wrap anywhere', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.tsx-actions'));
  assert.ok(wraps(ui, '.app-confirm-head'));
});

test('G13co: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13co clip tail 23: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co: +12 anywhere action/modal lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
