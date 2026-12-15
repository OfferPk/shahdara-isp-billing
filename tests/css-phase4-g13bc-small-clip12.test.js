// CSS Phase 4 G13bc — small sheets clip tail 12. The remaining
// settings/home summary, count pill, field-label and modal
// heading lines across the small lane gain wrapping so a long
// unbroken word wraps inside its card instead of pushing it
// wide. Flex summary/button/list lines and count pills take
// anywhere so min-content shrinks; headings take break-word. Ellipsis/nowrap name and chip lines stay
// one-line by design. No new hex.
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

test('G13bc: bulk-collect summary, picker buttons and count pill wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-settings-summary', 'anywhere'));
  assert.ok(wraps(bc, '.bc-date-btn, .bc-batch-method-btn', 'anywhere'));
  assert.ok(wraps(bc, '.bc-count', 'anywhere'));
});

test('G13bc: bulk-collect grid field label wraps anywhere, setup heading break-word', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-field', 'anywhere'));
  assert.ok(wraps(bc, '#collectSetupModal h2'));
});

test('G13bc: import field labels wrap and done list wraps anywhere', () => {
  const ci = strip(read('customer-import.css'));
  assert.ok(wraps(ci, '.ci-f', 'anywhere'));
  assert.ok(wraps(ci, '.bog-f', 'anywhere'));
  assert.ok(wraps(ci, '.ci-done-list li', 'anywhere'));
});

test('G13bc: tag heading/count and home summary/expenses heading wrap', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '#nctTagModal h2'));
  assert.ok(wraps(nct, '.nct-count', 'anywhere'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.home-collapsible-summary', 'anywhere'));
  assert.ok(wraps(sr, '> .expenses-recorded-heading'));
});

test('G13bc: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines // G13bf clip tail 13: +6 break-word heading/error/date/link lines // G13bc clip tail 12: +3 break-word heading lines
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines // G13bf: +6 anywhere (flex open/back/wa buttons, overdue links, complaints list) // G13bc: +9 anywhere (flex/grid summary/button/list/field-label + count pill lines)
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
