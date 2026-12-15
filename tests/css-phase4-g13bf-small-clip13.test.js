// CSS Phase 4 G13bf — small sheets clip tail 13. The remaining
// open-button, back/WhatsApp button, overdue link, complaints
// list, heading, error, date and link lines across the small
// lane gain wrapping so a long unbroken word wraps inside its
// card instead of pushing it wide. Flex button/link/list lines
// take anywhere so min-content shrinks; heading/error/date/
// link lines take break-word. Ellipsis/nowrap name and chip
// lines stay one-line by design. No new hex.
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

test('G13bf: open buttons wrap anywhere, duplicate heading and setup strong break-word', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.bc-open-btn', 'anywhere'));
  assert.ok(wraps(bc, '#bulkDuplicateDialog h2'));
  assert.ok(wraps(bc, '.qc-needs-setup p strong'));
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(wraps(nct, '.nct-open-btn', 'anywhere'));
});

test('G13bf: profile error lines break-word, complaints list anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  assert.ok(wraps(pu, '.profile-form-error:not([hidden])'));
  assert.ok(wraps(pu, '.contrib-warn.contrib-warn-error'));
  assert.ok(wraps(pu, '.profile-complaints-list li', 'anywhere'));
});

test('G13bf: date primary and backdated link break-word', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(wraps(pi, '.col-date .date-primary'));
  const uf = strip(read('ui-feedback.css'));
  assert.ok(wraps(uf, '.backdated-payment-link'));
});

test('G13bf: back, WhatsApp and overdue link lines wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  assert.ok(wraps(sr, '.sr-back-button', 'anywhere'));
  assert.ok(wraps(sr, '.home-today-wa-btn', 'anywhere'));
  assert.ok(wraps(sr, '.overdue-wa-link,\n.overdue-collect-link', 'anywhere'));
});

test('G13bf: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines // G13bf clip tail 13: +6 break-word heading/error/date/link lines
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines // G13bf: +6 anywhere (flex open/back/wa buttons, overdue links, complaints list)
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
