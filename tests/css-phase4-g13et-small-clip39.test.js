// CSS Phase 4 G13et — small sheets clip tail 39. Heading,
// title and label lines upgrade from break-word to anywhere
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

test('G13et: bulk-collect heading lines wrap anywhere', () => {
  const bc = strip(read('bulk-collect.css'));
  for (const sel of ['.qc-all-collected h4', '#bulkCollectModal h2',
    '.bc-cal-title', '#collectSetupModal h2', '.cs-row small'])
    assert.ok(wraps(bc, sel), sel);
});

test('G13et: customer-import heading lines wrap anywhere', () => {
  const ci = strip(read('customer-import.css'));
  for (const sel of ['#customerImportModal h2', '.ci-done-title'])
    assert.ok(wraps(ci, sel), sel);
});

test('G13et: payments-inbox heading lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.import-section h3', '.wallet-review-heading h3',
    '.wallet-review-group h4'])
    assert.ok(wraps(pi, sel), sel);
});

test('G13et: screen-router title/label lines wrap anywhere', () => {
  const sr = strip(read('screen-router.css'));
  for (const sel of ['.home-today-title', '.today-cell-label'])
    assert.ok(wraps(sr, sel), sel);
});

test('G13et: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13et clip tail 39: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
