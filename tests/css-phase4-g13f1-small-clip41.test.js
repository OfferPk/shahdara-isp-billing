// CSS Phase 4 G13f1 — small sheets clip tail 41. Prose,
// heading and label lines upgrade from break-word to anywhere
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
  const j = css.indexOf(sel);
  const body = j >= 0 ? css.slice(j, css.indexOf('}', j)) : '';
  return body.includes('overflow-wrap: break-word; overflow-wrap: anywhere;');
};

test('G13f1: bulk/customer-import heading/meta lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('bulk-collect.css')),
    '#bulkDuplicateDialog .bc-dup-heading h2'));
  assert.ok(wraps(strip(read('customer-import.css')), '.ci-done-list li span'));
});

test('G13f1: field-view big due/heading lines wrap anywhere', () => {
  const fv = strip(read('field-view.css'));
  for (const sel of ['.field-mode-view.field-view-big .field-mode-due-line',
    '.field-mode-view.field-view-big .field-mode-actions h3'])
    assert.ok(wraps(fv, sel), sel);
});

test('G13f1: payments label/help lines wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  for (const sel of ['.easypaisa-kpi-card .kpi-sub', '.col-date .date-secondary',
    '.text-muted'])
    assert.ok(wraps(pi, sel), sel);
  assert.ok(wraps(strip(read('payments-list.css')),
    '.tx-filter-help-tip > .transaction-filter-help'));
});

test('G13f1: profile/screen/ui note/heading lines wrap anywhere', () => {
  assert.ok(wraps(strip(read('profile-ui.css')), '.profile-form-save-note'));
  const sr = strip(read('screen-router.css'));
  for (const sel of ['.today-cell-sub', '.overdue-header-title'])
    assert.ok(wraps(sr, sel), sel);
  assert.ok(wraps(strip(read('ui-feedback.css')), '.app-confirm-title'));
});

test('G13f1: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13f1 clip tail 41: break-word fallback kept
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 407); // G13g2 clip tail 44: +12 anywhere chip/badge/value/label lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
