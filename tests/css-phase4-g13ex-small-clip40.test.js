// CSS Phase 4 G13ex — small sheets clip tail 40. Prose,
// heading and meta lines upgrade from break-word to anywhere
// (the break-word fallback is kept) so a long unbroken word
// wraps inside its line and flex/grid min-content shrinks.
// Ellipsis/nowrap name/meta lines and the G48a prose-meta
// fence stay as they are. No new hex.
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

test('G13ex: bulk-collect prose/heading lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  for (const sel of ['.bc-optional', '.bc-review-meta', '.bc-sheet-group',
    '#bulkDuplicateDialog h2', '.bc-dup-grid dt'])
    assert.ok(wraps(bc, sel), sel);
});

test('G13ex: customer-import prose/meta lines wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  for (const sel of ['.ci-attn', '.ci-line', '.bog-mohalla'])
    assert.ok(wraps(ci, sel), sel);
});

test('G13ex: profile heading/empty lines wrap anywhere', () => {
  const pu = strip(read('profile-ui.css'));
  for (const sel of ['.profile-name-row h2', '.profile-complaints-empty'])
    assert.ok(wraps(pu, sel), sel);
});

test('G13ex: ui-feedback confirm/toast lines wrap anywhere', () => {
  const uf = strip(read('ui-feedback.css'));
  for (const sel of ['.app-confirm-message', '.tsx-title'])
    assert.ok(wraps(uf, sel), sel);
});

test('G13ex: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13ex clip tail 40: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
