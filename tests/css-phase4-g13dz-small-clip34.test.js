// CSS Phase 4 G13dz — small sheets clip tail 34. Duplicate and
// collect-setup modal containers, import text area, easypaisa
// modal and table cells, field search, profile detail/month/
// empty containers, screen-router pane, and ui toast/search
// containers gain overflow-wrap: anywhere so a long unbroken
// word wraps inside its line instead of pushing the card wide;
// anywhere (not break-word) so flex/grid min-content shrinks.
// Ellipsis/nowrap name/meta lines stay one-line by design.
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
  const j = i >= 0 ? i : css.indexOf(sel + '{');
  return j >= 0 && css.slice(j, css.indexOf('}', j)).includes('overflow-wrap: ' + kind);
};

test('G13dz: duplicate/setup modals and import text wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '#bulkDuplicateDialog.bulk-duplicate-modal'));
  assert.ok(wraps(bc, '#collectSetupModal.collect-setup-modal'));
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-text'));
});

test('G13dz: easypaisa modal/cells and field search wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.easypaisa-modal'));
  assert.ok(wraps(pi, '.easypaisa-table td'));
  assert.ok(wraps(strip(read('field-view.css')),
    '.field-mode-view.field-view-big .field-mode-search'));
});

test('G13dz: profile detail/month/empty containers wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.detail-pane'));
  assert.ok(wraps(pu, '.month-card'));
  assert.ok(wraps(pu, '.empty-months'));
});

test('G13dz: screen-router pane and ui toast/search containers wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(sr.includes('#expensesView > .phase3-pane { display: flex; flex-direction: column; overflow-wrap: anywhere; }'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.tsx-stack, .tsx-stack[popover]'));
  assert.ok(wraps(ui, '.customer-list-search .search-help'));
});

test('G13dz: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dz clip tail 34: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
