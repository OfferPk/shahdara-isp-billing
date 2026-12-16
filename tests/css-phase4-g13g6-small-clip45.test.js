// CSS Phase 4 G13g6 — small sheets clip tail 45. Tag modal,
// profile action and expenses heading lines upgrade from
// break-word to anywhere (the break-word fallback is kept) so a
// long unbroken word wraps inside its line and flex/grid
// min-content shrinks. Ellipsis/nowrap name/meta lines and the
// G48a row-meta fence stay as they are. No new hex.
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
  for (let j = css.indexOf(sel); j >= 0; j = css.indexOf(sel, j + 1)) {
    const body = css.slice(j, css.indexOf('}', j));
    if (body.includes('overflow-wrap: break-word; overflow-wrap: anywhere;'))
      return true;
  }
  return false;
};

test('G13g6: tag heading/intro/label lines wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  for (const sel of ['#nctTagModal h2', '.nct-tag-intro', '.nct-search-label'])
    assert.ok(wraps(nct, sel), sel);
});

test('G13g6: tag row lines wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  for (const sel of ['.nct-row-num', '.nct-badge-new', '.nct-row-note',
    '.nct-row-month'])
    assert.ok(wraps(nct, sel), sel);
});

test('G13g6: tag review/total lines wrap anywhere', () => {
  const nct = strip(read('new-customer-tag.css'));
  for (const sel of ['.nct-review-meta', '.nct-review-empty',
    '.nct-total-line strong'])
    assert.ok(wraps(nct, sel), sel);
  // G48a fence: row meta stays break-word only.
  assert.ok(nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word;')); // G13o3: 0.78rem rides --text-rem-0-78
  assert.ok(!nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word; overflow-wrap: anywhere;'));
});

test('G13g6: profile action and expenses heading lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('profile-ui.css')),
    '.profile-more-actions-category-grid > button'));
  assert.ok(wraps(strip(read('screen-router.css')),
    '> .expenses-recorded-heading'));
});

test('G13g6: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13g6 clip tail 45: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 427); // G13h0 clip tail 46: +8 anywhere final small lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
