// CSS Phase 4 G13bn — small sheets clip tail 16. Remaining
// field-view big-touch, review/dup/setup, import, confirm/search-help
// and empty-months action-button lines gain overflow-wrap:
// anywhere so a long unbroken word wraps inside its button
// instead of pushing the card wide; anywhere (not break-word)
// so flex/grid min-content shrinks. Ellipsis/nowrap lines stay
// one-line. No new hex.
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

test('G13bn: field-view big-touch buttons wrap anywhere', () => {
  const fv = strip(read('field-view.css'));
  assert.ok(wraps(fv, '.field-mode-view.field-view-big .field-mode-customer-btn'));
  assert.ok(wraps(fv, '.field-mode-view.field-view-big .field-mode-action-btn'));
  assert.ok(wraps(fv, '.field-mode-view.field-view-big .field-mode-zone-chip'));
});

test('G13bn: bulk review, dup and setup buttons wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-review-head .secondary-button'));
  assert.ok(wraps(bc, '.bc-dup-actions button'));
  assert.ok(wraps(bc, '.qc-setup-actions button'));
});

test('G13bn: import link, preview and done buttons wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-form-link .text-button'));
  assert.ok(wraps(ci, '.ci-preview-head .text-button'));
  assert.ok(wraps(ci, '.ci-done-actions button'));
});

test('G13bn: confirm, search-help and empty-months buttons wrap anywhere', () => {
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.search-help > summary'));
  assert.ok(wraps(ui, 'button.app-confirm-btn:not([hidden])'));
  assert.ok(wraps(strip(read('profile-ui.css')), '.empty-months summary .secondary-button'));
});

test('G13bn: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bn clip tail 16: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn: +12 anywhere action-button lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
