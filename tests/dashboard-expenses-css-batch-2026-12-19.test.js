import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sr = read('screen-router.css'), dash = read('dark-contrast.css'),
  comp = dash, dark = dash;
test('overdue name stacks actions on phones', () => {
  assert.match(sr, /@media \(max-width: 620px\) \{[^}]*\.home-overdue-item \{ flex-wrap: wrap;/s);
  assert.match(sr, /\.overdue-item-info \{ flex: 1 1 var\(--geom-180\); \}/);
  assert.match(sr, /\.overdue-item-right \{ margin-inline-start: auto; \}/);
});
test('view-all and share/receipt tap targets reach 44px', () => {
  assert.match(sr, /\.overdue-view-all-link::after \{[^}]*inset: calc\(var\(--space-3-5\) \* -1\) 0;/);
  assert.match(dash, /\.home-share-menu-summary \{ min-height: var\(--btn-min-h\); \}/);
  assert.match(dash, /\.recent-payment-actions-menu > summary::after/);
});
test('urdu subtitle, staff select, worklist eyebrow, dns row', () => {
  assert.match(dash, /^\.urdu-subtitle \{ display: block; font-size: var\(--text-tab\);/m);
  assert.match(dash, /\.staff-perf-filter-group \{ flex: 1 1 var\(--geom-180\); min-width: 0; \}/);
  assert.match(dash, /\.staff-perf-toolbar select \{ width: 100%; max-width: 100%; \}/);
  assert.match(dash, /#workListModal \.worklist-modal-header \.eyebrow \{ white-space: normal;/);
  assert.match(dash, /#dashboardDnsModal \.otdr-slider-label-row \{ flex-wrap: wrap;/);
});
test('verdict, audit and backup chip colours/taps', () => {
  assert.match(dash, /\.verdict-banner\.badge-success \{ background: var\(--ds-success-bg\);/);
  assert.match(dash, /\.verdict-banner\.badge-danger \{ background: var\(--ds-danger-bg\);/);
  assert.match(dash, /\.audit-pill-review \{ background: var\(--color-warning-bg\);/);
  assert.match(dash, /\.audit-pill-error \{ background: var\(--ds-danger-bg\);/);
  assert.match(dash, /\.home-backup-chip-now::before, \.home-backup-chip-dismiss::before/);
});
test('roznamcha badge, required star, summaries, budget dark fills', () => {
  assert.match(comp, /button:not\(\[hidden\]\)\.expense-roznamcha-badge \{ min-height: 0 !important; display: inline-flex;/);
  assert.match(comp, /#expensesView \.phase3-form label \{ display: block; \}/);
  assert.match(comp, /\.wallet-ledger-summary, \.suspense-payments-summary, \.group-billing-summary \{ display: flex;/);
  assert.match(comp, /\[data-theme="dark"\] \.expense-budget-fill--ok \{ background: var\(--ds-success\); \}/);
  assert.match(comp, /\[data-theme="dark"\] \.expense-budget-fill--over \{ background: var\(--ds-danger\); \}/);
});
test('payroll paid/remaining badges keep semantic dark colours', () => {
  assert.match(dark, /\[data-theme="dark"\] \.report-status-paid \{ color: var\(--ds-success\); background: var\(--ds-success-bg\);/);
  assert.match(dark, /\[data-theme="dark"\] :is\(\.report-status-unpaid, \.report-status-pending\) \{ color: var\(--ds-warning\);/);
  assert.match(dark, /\[data-theme="dark"\] \.report-status-partial \{ color: var\(--color-info-strong\);/);
  assert.match(dark, /\[data-theme="dark"\] \.photo-hisaab-field--low :is\(input, select\)/);
});
