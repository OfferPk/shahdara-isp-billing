// CSS Phase 4 G13en — small sheets clip tail 37. Prose, count,
// empty and note lines in bulk-collect and customer-import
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

test('G13en: bulk-collect prose lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  for (const sel of ['.qc-head-charges', '.bc-dup-body p', '.bc-dup-warn'])
    assert.ok(wraps(bc, sel), sel);
});

test('G13en: collect-setup empty line wraps anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  assert.ok(wraps(bc, '.cs-empty'));
});

test('G13en: customer-import prose lines wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  for (const sel of ['.ci-form-link', '.ci-counts', '.ci-empty', '.ci-footer-note'])
    assert.ok(wraps(ci, sel), sel);
});

test('G13en: import done/bog lines wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  for (const sel of ['.ci-done-detail', '.bog-count', '.bog-note', '.bog-empty'])
    assert.ok(wraps(ci, sel), sel);
});

test('G13en: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13en clip tail 37: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
