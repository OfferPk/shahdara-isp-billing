// CSS Phase 4 G13aa — small sheets clip tail 5. The remaining
// label/title/sub prose lines across the small lane gain
// break-word so a long unbroken word wraps inside its card instead
// of pushing it wide. Ellipsis name/chip lines stay one-line by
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
const wraps = (css, sel) => {
  const i = css.indexOf(sel + ' {');
  return i >= 0 && css.slice(i, css.indexOf('}', i)).includes('overflow-wrap: break-word');
};

test('G13aa: search and calendar labels wrap', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-cal-title')); assert.ok(bc.includes('.cp-plan-heading') && bc.slice(bc.indexOf('.cp-plan-heading {'), bc.indexOf('}', bc.indexOf('.cp-plan-heading {'))).includes('overflow-wrap: anywhere'));
  assert.ok(wraps(strip(read('new-customer-tag.css')), '.nct-search-label'));
});

test('G13aa: import done title wraps', () => {
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-done-title'));
});

test('G13aa: inbox kpi and empty prose wrap', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.easypaisa-kpi-card .kpi-label', '.easypaisa-kpi-card .kpi-sub',
    '.easypaisa-empty-state h3', '.wallet-review-heading h3']) {
    assert.ok(wraps(pi, sel), sel);
  }
});

test('G13aa: transaction sub, profile name and home sub prose wrap', () => {
  assert.ok(strip(read('payments-list.css')).includes('.tx-sub { display: flex; align-items: center; gap: 6px; font-size: var(--text-xs); color: var(--color-muted-soft); min-width: 0; overflow-wrap: anywhere; }'));
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-name-row h2'));
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.today-cell-sub')); assert.ok(sr.slice(sr.indexOf('.overdue-item-sub {'), sr.indexOf('}', sr.indexOf('.overdue-item-sub {'))).includes('overflow-wrap: anywhere'));
});

test('G13aa: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines // G13bf clip tail 13: +6 break-word heading/error/date/link lines // G13bc clip tail 12: +3 break-word heading lines // G13ay clip tail 11: +1 break-word phone line // G13av clip tail 10: +7 break-word prose lines // G13as clip tail 9: +10 break-word prose lines // G13an clip tail 8: +11 break-word prose lines // G13ak clip tail 7: +10 break-word prose lines // G13af clip tail 6: +9 break-word prose lines
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines // G13bf: +6 anywhere (flex open/back/wa buttons, overdue links, complaints list) // G13bc: +9 anywhere (flex/grid summary/button/list/field-label + count pill lines) // G13ay: +11 anywhere (flex total/head/summary + badge/button lines) // G13av: +5 anywhere (badge/chip/grid review-main lines) // G13as: +2 anywhere (flex open-button smalls) // G13an: +1 anywhere (flex profile counter) // G13ak: +2 anywhere (flex list captions) // G13af: +3 anywhere (import code, flex review heads)
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
