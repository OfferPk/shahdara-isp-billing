// CSS Phase 4 G13bk — small sheets clip tail 15. Remaining
// untag/remove buttons, status badges/chips, search label and
// profile action lines gain wrapping so a long unbroken word
// wraps inside its control or badge instead of pushing the card
// wide. Button/action lines take anywhere so min-content
// shrinks; badge/chip/label lines take break-word.
// Ellipsis/nowrap lines stay one-line. No new hex.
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

test('G13bk: search label break-word, import chips break-word, remove anywhere', () => {
  assert.ok(wraps(strip(read('bulk-collect.css')), '.bc-search-label'));
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-chip-warn'));
  assert.ok(wraps(ci, '.ci-chip-error'));
  assert.ok(wraps(ci, '.bog-chip-free'));
  assert.ok(wraps(ci, '.ci-remove', 'anywhere'));
});

test('G13bk: untag and remove buttons wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-untag-btn', 'anywhere'));
  assert.ok(wraps(nct, '.nct-remove-btn', 'anywhere'));
});

test('G13bk: inbox status badges break-word', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.badge-sent'));
  assert.ok(wraps(pi, '.badge-recorded'));
  assert.ok(wraps(pi, '.badge-review'));
  assert.ok(wraps(pi, '.badge-pending'));
});

test('G13bk: empty-months summary wraps anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.empty-months summary', 'anywhere'));
});

test('G13bk: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
