// CSS Phase 4 G13dd — small sheets clip tail 27. Bulk calendar grid,
// collect-setup card, collect grid/row span and plan row/cell, tag
// views, collect select-all, overdue right side, PKR note chips
// and customer add / pane heading actions gain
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

test('G13dd: bulk calendar/setup/collect/plan lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-cal-week, .bc-cal-grid'));
  assert.ok(wraps(bc, '#collectSetupModal .collect-setup-card'));
  assert.ok(wraps(bc, '.cs-grid'));
  assert.ok(wraps(bc, '.cs-row span'));
  assert.ok(wraps(bc, '.cp-plan-row'));
  assert.ok(wraps(bc, '.cp-plan-cell'));
});

test('G13dd: tag views wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '#nctTagModal .nct-tag-card > #nctTagTaggedView'));
});

test('G13dd: collect select-all wraps anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.cs-select-all'));
});

test('G13dd: overdue right, PKR chips and customer actions wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.overdue-item-right'));
  assert.ok(sr.includes('.pkr-note-chips{display:flex;'));
  const i = sr.indexOf('.pkr-note-chips{');
  assert.ok(sr.slice(i, sr.indexOf('}', i)).includes('overflow-wrap: anywhere'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.cust-add-actions'));
  assert.ok(wraps(ui, '#customerPane .pane-heading-actions'));
});

test('G13dd: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dd clip tail 27: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd: +12 anywhere card/grid lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
