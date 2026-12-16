// CSS Phase 4 G13ef — small sheets clip tail 35. Transactions
// pane/summary, filters, meta and day-header lines, table
// search group, detail title row, save-mohalla button,
// home regions, easypaisa KPI value, and field due line gain
// overflow-wrap: anywhere so a long unbroken word wraps inside
// its line instead of pushing the card wide; anywhere (not
// break-word) so flex/grid min-content shrinks.
// Ellipsis/nowrap name/meta lines stay one-line by design.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;
const wraps = (css, sel, kind = 'anywhere') => {
  const i = css.indexOf(sel + ' {');
  const j = i >= 0 ? i : css.indexOf(sel + '{');
  return j >= 0 && css.slice(j, css.indexOf('}', j)).includes('overflow-wrap: ' + kind);
};

test('G13ef: transactions pane/summary wrap anywhere', () => {
  const pl = strip(read('payments-list.css'));
  assert.ok(wraps(pl, '#transactionsView .transactions-pane'));
  assert.ok(wraps(pl, '#transactionsView .transactions-pane > #transactionSummaryBar'));
  assert.ok(strip(read('screen-router.css')).includes(
    '.table-filter-toolbar > .table-filter-group.search-group {\n    display: flex;\n    flex-wrap: wrap;\n    gap: var(--space-2);\n    overflow-wrap: anywhere;'));
});

test('G13ef: transaction filters/meta/day-header wrap anywhere', () => {
  const pl = strip(read('payments-list.css'));
  assert.ok(wraps(pl, '#transactionsView .transaction-filters'));
  assert.ok(wraps(pl, '#transactionsView .transaction-filter-actions'));
  assert.ok(pl.includes('.tx-details .transaction-meta, .tx-details .transaction-context { margin: 0; font-size: var(--text-px-12-5); overflow-wrap: break-word; overflow-wrap: anywhere; }'));
  assert.ok(pl.includes('#transactionsList .tx-day-header { font-size: var(--text-xs); margin-top: var(--space-1-5); overflow-wrap: anywhere; }'));
});

test('G13ef: detail title/save/home regions wrap anywhere', () => {
  assert.ok(wraps(strip(read('profile-ui.css')), '.detail-title-row'));
  assert.ok(wraps(strip(read('ui-feedback.css')), '#saveMohallaButton'));
  assert.ok(strip(read('screen-router.css')).includes(
    '.home-collapsible-section > .provider-cost-breakdown {\n  padding: var(--space-3) 14px;\n  overflow-wrap: anywhere;'));
});

test('G13ef: easypaisa KPI value and field due wrap anywhere', () => {
  const pi = strip(read('payments-inbox.css'));
  assert.ok(pi.includes('.easypaisa-kpi-card .kpi-value {\n    font-size: var(--text-px-18);\n    overflow-wrap: anywhere;'));
  assert.ok(wraps(strip(read('field-view.css')),
    '.field-mode-view.field-view-big .field-mode-customer-due'));
});

test('G13ef: wrap census across the small lane', () => {
  const total = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: break-word'), 0);
  assert.equal(total, 130); // G13ef clip tail 35: break-word census unmoved
  const anywhere = SMALL.reduce((n, f) => n + count(f, 'overflow-wrap: anywhere'), 0);
  assert.equal(anywhere, 427); // G13h0 clip tail 46: +8 anywhere final small lines
  for (const f of SMALL) assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});
