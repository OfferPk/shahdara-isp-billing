// CSS Phase 4 G13k — small sheets clip tail. Prose intro/note/
// empty/hint lines across the small lane gain break-word so a long
// unbroken word wraps inside its card instead of pushing it wide.
// Anywhere stays for unbroken values (G48a). No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;

test('G13k: bulk and import prose lines wrap', () => {
  const bulk = strip(read('bulk-collect.css'));
  assert.ok(bulk.includes('.bc-hint { margin: 0; font-size: var(--text-xs); color: var(--muted); overflow-wrap: break-word; }'));
  assert.ok(bulk.includes('.cs-empty {'));
  assert.ok(bulk.includes('text-align: center; color: var(--muted); overflow-wrap: break-word; }'));
  const ci = strip(read('customer-import.css'));
  for (const sel of ['.ci-note', '.ci-empty', '.bog-hint', '.bog-empty']) {
    const i = ci.indexOf(sel + ' {');
    assert.ok(i >= 0 && ci.slice(i, ci.indexOf('}', i)).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13k: tag and inbox prose lines wrap', () => {
  const nct = strip(read('new-customer-tag.css'));
  for (const sel of ['.nct-tag-intro', '.nct-review-empty']) {
    const i = nct.indexOf(sel + ' {');
    assert.ok(i >= 0 && nct.slice(i, nct.indexOf('}', i)).includes('overflow-wrap: break-word'), sel);
  }
  const inbox = strip(read('payments-inbox.css'));
  for (const sel of ['.form-hint', '.wallet-review-note']) {
    const i = inbox.indexOf(sel + ' {');
    assert.ok(i >= 0 && inbox.slice(i, inbox.indexOf('}', i)).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13k: profile, shell and confirm prose lines wrap', () => {
  assert.ok(strip(read('profile-ui.css')).includes('.profile-complaints-empty { margin: 0 0 var(--space-3); color: var(--muted); font-size: var(--text-xs); overflow-wrap: break-word; }'));
  assert.ok(strip(read('screen-router.css')).includes('.shell-empty-message { margin: var(--space-1) 0 0; font-size: 13px; color: var(--muted); overflow-wrap: break-word; }'));
  assert.ok(strip(read('ui-feedback.css')).includes('.app-confirm-message { margin: 0; color: var(--muted); line-height: 1.5; font-size: 14px; overflow-wrap: break-word; }'));
});

test('G13k: break-word census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  // G13m: field-view/payments-list prose tail adds nine break-word sites.
    // G13s: note/hint/detail prose tail adds twelve break-word sites.
  // G13w: status/home prose tail adds twelve break-word sites.
  // G13aa: label/title/sub prose tail adds twelve break-word sites.
  assert.equal(total, 130); // G13bk clip tail 15: +8 break-word badge/chip/label lines // G13bi clip tail 14: +4 break-word badge/chip lines // G13bf clip tail 13: +6 break-word heading/error/date/link lines // G13bc clip tail 12: +3 break-word heading lines // G13ay clip tail 11: +1 break-word phone line // G13av clip tail 10: +7 break-word prose lines // G13as clip tail 9: +10 break-word prose lines // G13an clip tail 8: +11 break-word prose lines // G13ak clip tail 7: +10 break-word prose lines // G13af clip tail 6: +9 break-word prose lines
  // G13s: import detail/footer/done/bog notes join the census.
  // G13w: import status lines join the census.
  // G13aa: import done title joins the census.
  assert.equal(count('customer-import.css', 'overflow-wrap: break-word'), 23) // G13bk warn/error/free chips // G13bi ok chip // G13as import title/attn // G13an ci-line/done span // G13ak form-link/counts/bog lines;
  // G13s: shell empty title joins the census.
  // G13w: home today/overdue prose lines join the census.
  // G13aa: home/overdue sub lines join the census.
  assert.equal(count('screen-router.css', 'overflow-wrap: break-word'), 11) // G13bc expenses heading // G13av overdue amount // G13as today value;
  // G13w: toast/confirm titles and save hint join the census.
  assert.equal(count('ui-feedback.css', 'overflow-wrap: break-word'), 9) // G13bf backdated link // G13an field error/search help // G13ak pf-error; // G13af field label
});

test('G13k: anywhere and ellipsis treatments stay put', () => {
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  // G13m: grid confirm label takes anywhere (break-word cannot shrink
  // a grid item's min-content), so the anywhere census moves by one.
  // G13aa: flex prose lines take anywhere so min-content shrinks.
  assert.equal(anywhere, 227); // G13dm clip tail 29: +12 anywhere label/meta lines // G13dh clip tail 28: +12 anywhere container lines // G13dd clip tail 27: +12 anywhere card/grid lines // G13cz clip tail 26: +12 anywhere card/grid lines // G13cw clip tail 25: +12 anywhere modal/grid lines // G13cs clip tail 24: +12 anywhere modal/grid lines // G13co clip tail 23: +12 anywhere action/modal lines // G13cl clip tail 22: +12 anywhere search/list/action lines // G13ch clip tail 21: +12 anywhere review/footer/action lines // G13cd clip tail 20: +12 anywhere heading/row/toolbar lines // G13bz clip tail 19: +12 anywhere head/info/button lines // G13bv clip tail 18: +12 anywhere row/toggle lines // G13bs clip tail 17: +12 anywhere action/row lines // G13bn clip tail 16: +12 anywhere action-button lines // G13bk: +4 anywhere untag/remove/empty-months lines // G13bi: +8 anywhere action-button lines // G13bf: +6 anywhere (flex open/back/wa buttons, overdue links, complaints list) // G13bc: +9 anywhere (flex/grid summary/button/list/field-label + count pill lines) // G13ay: +11 anywhere (flex total/head/summary + badge/button lines) // G13av: +5 anywhere (badge/chip/grid review-main lines) // G13as: +2 anywhere (flex open-button smalls) // G13an: +1 anywhere (flex profile counter) // G13ak: +2 anywhere (flex list captions) // G13af: +3 anywhere (import code, flex review heads)
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
