// CSS Phase 4 G13m — small sheets clip tail 2. The field-view and
// payments-list prose/name lines G13k named as its tail gain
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

test('G13m: field-view big name and due lines wrap', () => {
  const css = strip(read('field-view.css'));
  for (const sel of [
    '.field-mode-view.field-view-big .field-mode-customer-main strong',
    '.field-mode-view.field-view-big .field-mode-actions h3',
    '.field-mode-view.field-view-big .field-mode-due-line',
    '.field-mode-view.field-view-big .field-mode-receipt p strong',
  ]) assert.ok(wraps(css, sel), sel);
});

test('G13m: field-view toggle and outcome labels wrap', () => {
  const css = strip(read('field-view.css'));
  assert.ok(wraps(css, '.field-view-toggle-btn'));
  assert.ok(wraps(css, '.field-view-outcome-btn'));
});

test('G13m: payments-list prose lines wrap', () => {
  const css = strip(read('payments-list.css'));
  assert.ok(wraps(css, '#transactionsList .tx-day-header'));
  assert.ok(css.includes('.tx-details .transaction-meta, .tx-details .transaction-context { margin: 0; font-size: 12.5px; overflow-wrap: break-word; }'));
  assert.ok(wraps(css, '.tx-filter-help-tip > .transaction-filter-help'));
  assert.ok(css.includes('.app-confirm-input { display: grid; gap: var(--space-1); font-size: var(--text-md); font-weight: 600; color: var(--color-ink-soft); overflow-wrap: anywhere; }'));
});

test('G13m: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
    // G13s: note/hint/detail prose tail adds twelve break-word sites.
  // G13w: status/home prose tail adds twelve break-word sites.
  // G13aa: label/title/sub prose tail adds twelve break-word sites.
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines // G13bf clip tail 13: +6 break-word heading/error/date/link lines // G13bc clip tail 12: +3 break-word heading lines // G13ay clip tail 11: +1 break-word phone line // G13av clip tail 10: +7 break-word prose lines // G13as clip tail 9: +10 break-word prose lines // G13an clip tail 8: +11 break-word prose lines // G13ak clip tail 7: +10 break-word prose lines // G13af clip tail 6: +9 break-word prose lines
  assert.equal(count('field-view.css', 'overflow-wrap: break-word'), 6);
  // G13aa: transaction sub line joins the census.
  assert.equal(count('payments-list.css', 'overflow-wrap: break-word'), 4) // G13af summary label;
});

test('G13m: anywhere, break-all and ellipsis treatments stay put', () => {
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  // G13aa: flex prose lines take anywhere so min-content shrinks.
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines // G13bf: +6 anywhere (flex open/back/wa buttons, overdue links, complaints list) // G13bc: +9 anywhere (flex/grid summary/button/list/field-label + count pill lines) // G13ay: +11 anywhere (flex total/head/summary + badge/button lines) // G13av: +5 anywhere (badge/chip/grid review-main lines) // G13as: +2 anywhere (flex open-button smalls) // G13an: +1 anywhere (flex profile counter) // G13ak: +2 anywhere (flex list captions) // G13af: +3 anywhere (import code, flex review heads)
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
  const css = strip(read('payments-list.css'));
  assert.ok(css.includes('white-space: nowrap; overflow: hidden; text-overflow: ellipsis;'));
});
