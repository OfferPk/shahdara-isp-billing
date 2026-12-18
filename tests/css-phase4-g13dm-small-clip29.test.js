// CSS Phase 4 G13dm — small sheets clip tail 29. Mohalla pills,
// calendar week labels, summary caret, billed plan hint, import
// error detail, inbox empty icon, transaction avatar, transaction
// customer number, overdue amount, dirty save hint, toast icon and
// compact customer number line gain overflow-wrap: anywhere so a
// long unbroken word wraps inside its line instead of pushing the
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

test('G13dm: bulk pills, week labels and billed hint wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-mohalla-pills'));
  assert.ok(wraps(bc, '.bc-cal-week span'));
  assert.ok(wraps(bc, '.cp-plan-hint[data-state="billed"]'));
  assert.ok(wraps(bc, '.bc-summary-caret'));
});

test('G13dm: import error detail and inbox empty icon wrap anywhere', () => {
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-row.is-error .ci-detail'));
  assert.ok(wraps(strip(read('payments-inbox.css')), '.easypaisa-empty-state .empty-icon'));
});

test('G13dm: transaction avatar and customer number wrap anywhere', () => {
  const pl = strip(read('payments-list.css'));
  assert.ok(wraps(pl, '.tx-avatar'));
  assert.ok(wraps(pl, '.tx-main .transaction-customer-number'));
});

test('G13dm: overdue amount, dirty hint and number line wrap anywhere', () => {
  assert.ok(wraps(strip(read('screen-router.css')), '.overdue-item-sub .overdue-item-amount'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.profile-save-hint[data-state="dirty"]'));
  // The dead compact number-line rule (old card shape) is removed.
  assert.ok(!ui.includes('.customer-number-line'));
  assert.ok(wraps(ui, '.tsx-icon'));
});

test('G13dm: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dm clip tail 29: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 427); // G13h0 clip tail 46: +8 anywhere final small lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
