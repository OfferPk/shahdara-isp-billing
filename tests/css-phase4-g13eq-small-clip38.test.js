// CSS Phase 4 G13eq — small sheets clip tail 38. Prose, empty,
// hint and note lines in payments-inbox and screen-router
// upgrade from break-word to anywhere (the break-word fallback
// is kept) so a long unbroken word wraps inside its line and
// flex/grid min-content shrinks. Ellipsis/nowrap name/meta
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
const wraps = (css, sel) => {
  const j = css.indexOf(sel + ' {');
  const body = j >= 0 ? css.slice(j, css.indexOf('}', j)) : '';
  return body.includes('overflow-wrap: break-word; overflow-wrap: anywhere;');
};

test('G13eq: easypaisa empty lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.easypaisa-empty-state', '.easypaisa-empty-state h3',
    '.easypaisa-empty-state p', '.form-hint'])
    assert.ok(wraps(pi, sel), sel);
});

test('G13eq: wallet review prose lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.wallet-review-heading p', '.wallet-review-dup p',
    '.wallet-review-dup ul', '.wallet-review-note'])
    assert.ok(wraps(pi, sel), sel);
});

test('G13eq: shell empty lines wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  for (const sel of ['.shell-empty-title', '.shell-empty-message'])
    assert.ok(wraps(sr, sel), sel);
});

test('G13eq: home/overdue prose lines wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  for (const sel of ['.home-today-subtitle', '.overdue-empty-item'])
    assert.ok(wraps(sr, sel), sel);
});

test('G13eq: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13eq clip tail 38: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
