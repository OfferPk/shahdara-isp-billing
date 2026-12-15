// CSS Phase 4 G13bi — small sheets clip tail 14. Remaining
// action-button and badge/chip lines across the small lane gain
// wrapping so a long unbroken word wraps inside its control or
// badge instead of pushing the card wide. Button lines take
// anywhere so min-content shrinks; badge/chip lines take
// break-word. Ellipsis/nowrap lines stay one-line. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;
const wraps = (css, sel, kind = 'break-word') => {
  const i = css.indexOf(sel + ' {');
  return i >= 0 && css.slice(i, css.indexOf('}', i)).includes('overflow-wrap: ' + kind);
};

test('G13bi: bulk-collect action buttons wrap anywhere, added badge break-word', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.qc-show-all-btn', 'anywhere'));
  assert.ok(wraps(bc, '.qc-clear-mohalla-btn', 'anywhere'));
  assert.ok(wraps(bc, '.bc-row-add', 'anywhere'));
  assert.ok(wraps(bc, '.bc-remove-btn', 'anywhere'));
  assert.ok(wraps(bc, '.bc-badge-added'));
});

test('G13bi: customer-import buttons wrap anywhere, ok chip break-word', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-file-btn', 'anywhere'));
  assert.ok(wraps(ci, '.ci-sample-btn', 'anywhere'));
  assert.ok(wraps(ci, '.ci-primary', 'anywhere'));
  assert.ok(wraps(ci, '.ci-chip-ok'));
});

test('G13bi: tag view button anywhere, new badge break-word', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-view-btn', 'anywhere'));
  assert.ok(wraps(nct, '.nct-badge-new'));
});

test('G13bi: received badge break-word', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.badge-received'));
});

test('G13bi: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
