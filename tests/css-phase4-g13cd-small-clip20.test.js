// CSS Phase 4 G13cd — small sheets clip tail 20. Modal headings,
// bulk/import/tag rows, filter toolbars, empty-month actions, home
// today header and the customer list toolbar gain overflow-wrap:
// anywhere so a long unbroken word wraps inside its row/toolbar
// instead of pushing the card wide; anywhere (not break-word) so
// flex/grid min-content shrinks. Ellipsis/nowrap name/meta lines
// stay one-line by design. No new hex.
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

test('G13cd: bulk modal heading, row and review item wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '#bulkCollectModal .modal-heading'));
  assert.ok(wraps(bc, '.bc-row'));
  assert.ok(wraps(bc, '.bc-review-item'));
});

test('G13cd: import modal heading and row wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '#customerImportModal .modal-heading'));
  assert.ok(wraps(ci, '.ci-row'));
});

test('G13cd: tag modal heading/review item and inbox filter toolbar wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '#nctTagModal .modal-heading'));
  assert.ok(wraps(nct, '.nct-review-item'));
  assert.ok(wraps(strip(read('payments-inbox.css')), '.easypaisa-filter-toolbar'));
});

test('G13cd: transaction side, empty-month actions, today header, list toolbar wrap anywhere', () => {
  assert.ok(wraps(strip(read('payments-list.css')), '.tx-side'));
  assert.ok(wraps(strip(read('profile-ui.css')), '.empty-month-actions'));
  assert.ok(wraps(strip(read('screen-router.css')), '.home-today-header'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '.cust-list-toolbar'));
});

test('G13cd: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13cd clip tail 20: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd: +12 anywhere heading/row/toolbar lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
