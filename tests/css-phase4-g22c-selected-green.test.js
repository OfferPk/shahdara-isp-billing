// CSS Phase 4 G22c — selected-green + month-status first
// screen (prep css-phase4-g13g22-prep.md split 3). The
// customer table row was the last blue selected state:
// field-mode and customer-select already ride mint/green,
// so the row joins them and its dark blue twin is gone
// (mint/green flip in the dark token blocks). The
// month-status family (with its billing/report/incident
// siblings in the same rules) moves off literal hex onto
// the ds-status token variants components already uses;
// dark-contrast pairs stay. No new hex; classes JS toggles
// are unchanged, only declarations move.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const body = strip(read('styles.css'));

test('G22c: customer table row selected is mint/green', () => {
  assert.ok(body.includes(
    '.customer-table-row.is-selected {\n  background: var(--mint);\n  border-inline-start: 4px solid var(--green);\n}'),
    'selected row not on mint/green');
  assert.ok(!body.includes('[data-theme="dark"] .customer-table-row.is-selected'),
    'dark blue selected twin remains');
});

test('G22c: selected states agree across screens', () => {
  const components = strip(read('components.css'));
  assert.ok(components.includes(
    '.field-mode-customer-btn.is-selected {\n  border-color: var(--green);\n  background: var(--mint);'),
    'field-mode selected pin moved');
  assert.ok(body.includes(
    '.customer-select[aria-current=true]{background:var(--mint);color:var(--green)}'),
    'customer-select selected pin moved');
});

test('G22c: month-status received rides ds-success tokens', () => {
  assert.ok(body.includes(
    '.customer-billing-badge.status-received, .month-status.status-received,\n.report-status-paid, .incident-resolved {\n  background: var(--ds-success-bg);\n  color: var(--ds-success);\n  border-color: var(--ds-success-border);'),
    'received status not on ds-success');
  assert.ok(body.includes(
    '.month-status.status-received,.incident-resolved{background:var(--ds-success-bg);color:var(--ds-success);border-color:var(--ds-success-border)}'),
    'later received override not on ds-success');
});

test('G22c: month-status pending rides ds-warning tokens', () => {
  assert.ok(body.includes(
    '.customer-billing-badge.status-pending, .month-status.status-pending,\n.report-status-pending, .report-status-unpaid, .incident-open {\n  background: var(--ds-warning-bg);\n  color: var(--ds-warning);\n  border-color: var(--ds-warning-border);'),
    'pending status not on ds-warning');
  assert.ok(body.includes(
    '.month-status.status-pending,.incident-open{background:var(--ds-warning-bg);color:var(--ds-warning);border-color:var(--ds-warning-border)}'),
    'later pending override not on ds-warning');
});

test('G22c: month-status partial/empty ride info/neutral tokens', () => {
  assert.ok(body.includes(
    '.customer-billing-badge.status-partial, .month-status.status-partial,\n.report-status-partial {\n  background: var(--color-info-bg);\n  color: var(--color-info-strong);\n  border-color: var(--color-info);'),
    'partial status not on info tokens');
  assert.ok(body.includes(
    '.customer-billing-badge.status-empty, .month-status.status-empty,\n.report-status-not-set, .archive-state-badge {\n  background: var(--surface-soft);\n  color: var(--muted);\n  border-color: var(--ds-border);'),
    'empty status not on neutral tokens');
});
