// CSS Phase 4 G13ds — small sheets clip tail 31. Search boxes,
// calendar blank, import done block, easypaisa view and wallet
// duplicate box, transaction filter help tip, profile category
// and complaints section, home collapsible and today sections
// and bulk tools gain overflow-wrap: anywhere so a long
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

test('G13ds: bulk search box and calendar blank wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-search-box'));
  assert.ok(wraps(bc, '.bc-cal-blank'));
});

test('G13ds: import done block and tag search box wrap anywhere', () => {
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-done'));
  assert.ok(wraps(strip(read('new-customer-tag.css')), '.nct-search-box'));
});

test('G13ds: easypaisa view, wallet duplicate and filter help wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.easypaisa-view'));
  assert.ok(wraps(pi, '.wallet-review-dup'));
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-filter-help-tip'));
});

test('G13ds: profile, home and bulk-tools lines wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.profile-more-actions-category'));
  assert.ok(wraps(pu, '.profile-complaints-section'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.home-collapsible-section'));
  assert.ok(wraps(sr, '.home-today-section'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '.cust-bulk-tools'));
});

test('G13ds: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13ds clip tail 31: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
