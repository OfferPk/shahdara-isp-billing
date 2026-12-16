// CSS Phase 4 G48a — small clip + text tail. The last sub-floor
// text in the small lane rises to the label floor token, exact
// floor-size literals ride the same token, and prose meta lines
// clip with break-word instead of anywhere (anywhere also breaks
// short words mid-line; break-word only splits when a word cannot
// fit). Anywhere stays where unbroken values live: duplicate
// dialog values, toast/confirm subjects, identity phone line.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];

test('G48a: no sub-floor font-size remains in the small lane', () => {
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) {
      const px = m[2] === 'rem' ? Number(m[1]) * 16 : Number(m[1]);
      assert.ok(px === 0 || px >= 12, `${f}: sub-floor ${m[0]}`);
    }
  }
});

test('G48a: raised sites ride the floor token', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(nct.includes('.nct-hint { margin: 0; font-size: var(--text-xs);'));
  assert.ok(nct.includes('.nct-review-meta { font-size: var(--text-xs);'));
  assert.ok(strip(read('payments-inbox.css')).includes('.fee-val {\n  overflow-wrap: break-word; overflow-wrap: anywhere;\n  font-size: var(--text-xs);')); // G13f9: anywhere upgrade, fallback + floor kept
});

test('G48a: exact floor literals tokenized in bulk and import', () => {
  for (const f of ['bulk-collect.css', 'customer-import.css', 'new-customer-tag.css']) {
    assert.ok(!strip(read(f)).includes('font-size: 0.75rem'), f);
  }
});

test('G48a: prose meta clips with break-word, not anywhere', () => {
  assert.ok(strip(read('bulk-collect.css')).includes('.bc-review-meta { font-size: var(--text-xs); color: var(--muted); overflow-wrap: break-word;'));
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word;')); // G13o3: 0.78rem rides --text-rem-0-78
  assert.ok(!nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word; overflow-wrap: anywhere;')); // G13g6: row-meta fence stays break-word only
  // G13af/G13ak: flex review head + flex list caption take anywhere so min-content shrinks; prose meta stays break-word.
  assert.equal(nct.split('overflow-wrap: anywhere').length - 1, 41); // G13g6: tag heading/intro/label/row/review lines take anywhere, row-meta fence stays break-word // G13ej: status+hint take anywhere (unbroken error text), prose meta stays break-word // G13ds: search box takes anywhere // G13dp: search icon takes anywhere // G13dd: tag views take anywhere // G13cz: tag card takes anywhere // G13cw: row entry takes anywhere // G13cs: row badges take anywhere // G13co: review list takes anywhere // G13cl: search + pick-list take anywhere // G13ch: review + footer take anywhere // G13cd: modal heading + review item take anywhere // G13bz: review-head + row-info take anywhere // G13bv: view-toggle + row take anywhere // G13bs: apply button takes anywhere // G13bk: untag/remove buttons take anywhere // G13bi: view button takes anywhere // G13bf: open button takes anywhere // G13bc: count pill takes anywhere // G13ay: total line takes anywhere // G13av: badge + grid review-main take anywhere // G13as: flex open-button small takes anywhere
  assert.ok(nct.includes('.nct-review-head h3 { margin: 0; overflow-wrap: anywhere;'));
  assert.ok(strip(read('payments-inbox.css')).includes('overflow-wrap: break-word;'));
  assert.ok(strip(read('profile-ui.css')).includes('overflow-wrap: break-word;'));
});

test('G48a: anywhere kept for unbroken values', () => {
  assert.ok(strip(read('bulk-collect.css')).includes('.bc-dup-grid dd { margin: 0; font-weight: 700; overflow-wrap: anywhere; }'));
  assert.ok(strip(read('ui-feedback.css')).includes('.tsx-message { color: var(--color-neutral-200); font-size: var(--text-tab); line-height: var(--leading-1-4); overflow-wrap: anywhere; }')); // G13j0: 13px via --text-tab; G13m2: 1.4 via --leading-1-4;
  assert.ok(strip(read('profile-ui.css')).includes('.detail-identity-line'));
});
