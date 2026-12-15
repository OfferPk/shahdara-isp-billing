// CSS Phase 4 G13dp — small sheets clip tail 30. Field caret,
// search icons, sheet check, calendar nav/day, import done icon,
// mobile row status, transaction chevron, screen badge, summary
// arrow and confirm icon gain overflow-wrap: anywhere so a long
// unbroken word wraps inside its line instead of pushing the card
// wide; anywhere (not break-word) so flex/grid min-content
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

test('G13dp: bulk caret, search icon and sheet check wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-field-caret'));
  assert.ok(wraps(bc, '.bc-search-icon'));
  assert.ok(wraps(bc, '.bc-sheet-option-check'));
});

test('G13dp: calendar nav and day wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-cal-nav'));
  assert.ok(wraps(bc, '.bc-cal-day'));
});

test('G13dp: import done icon and tag search icon wrap anywhere', () => {
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-done-icon'));
  assert.ok(wraps(strip(read('new-customer-tag.css')), '.nct-search-icon'));
});

test('G13dp: row status, chevron, badge, arrow and confirm icon wrap anywhere', () => {
  assert.ok(wraps(strip(read('payments-inbox.css')), '.row-status-mobile'));
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-chevron'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.sr-screen-badge'));
  assert.ok(wraps(sr, '.home-collapsible-summary .summary-arrow'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '.app-confirm-icon'));
});

test('G13dp: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13dp clip tail 30: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
