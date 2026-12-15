// CSS Phase 4 G13du — small sheets clip tail 32. QC charge line,
// import input actions, profile more-actions, easypaisa filter
// selects and table card, transaction day group and header,
// profile phone row, screen title block, home overdue wrap and
// customer eyebrow labels gain overflow-wrap: anywhere so a long
// unbroken word wraps inside its line instead of pushing the
// card wide; anywhere (not break-word) so flex/grid min-content
// shrinks. Ellipsis/nowrap name/meta lines stay one-line by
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

test('G13du: QC charge line and import input actions wrap anywhere', () => {
  assert.ok(wraps(strip(read('bulk-collect.css')), '.qc-head-charge-line'));
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-input-actions'));
});

test('G13du: profile more-actions container wraps anywhere', () => {
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-more-actions'));
});

test('G13du: easypaisa filter selects and table card wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.filter-selects-group'));
  assert.ok(wraps(pi, '.easypaisa-table-card'));
});

test('G13du: transaction, profile, screen and eyebrow lines wrap anywhere', () => {
  const pl = strip(read('payments-list.css'));
  assert.ok(wraps(pl, '.tx-day-group'));
  assert.ok(wraps(pl, 'summary.tx-day-header'));
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-top-phone-row'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.sr-title-block'));
  assert.ok(wraps(sr, '.home-today-overdue-wrap'));
  const ui = strip(read('ui-feedback.css'));
  assert.ok(wraps(ui, '.cust-action-group .eyebrow'));
  assert.ok(wraps(ui, '.cust-bulk-tools-summary .eyebrow'));
});

test('G13du: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13du clip tail 32: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
