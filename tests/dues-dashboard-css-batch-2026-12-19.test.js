import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const dash = readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const comp = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
test('profile stays on secondary row', () => {
  assert.match(comp, /\.defaulter-card-actions-secondary \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
  assert.match(comp, /\.defaulter-view-btn \{ min-width: 0; width: 100%; \}/);
});
test('recent payments pill count full opacity', () => {
  assert.match(dash, /\.recent-payment-pill-count \{ opacity: 1; \}/);
});
test('ltv plural grid, sim card, dashboard table styled', () => {
  assert.match(dash, /\.ltv-kpis-summary-grid \{ display: grid;/);
  assert.match(dash, /\.sim-controls-card \{/);
  assert.match(dash, /\.dashboard-table th, \.dashboard-table td \{/);
});
test('status tones and aerial aliases coloured', () => {
  for (const c of ['status-good','status-watchlist','status-delinquent','status-pill-active','status-pill-pending','status-pill-offline'])
    assert.ok(dash.includes(`.status-pill.${c} {`), c);
});
test('briefing stacks, worklist reserve, kpi-mini, pre-due, fdt', () => {
  assert.match(dash, /\.briefing-grid-2 \{ grid-template-columns: 1fr; \}/);
  assert.match(dash, /#workListModal \.worklist-item \{ contain-intrinsic-size: auto calc; \}/);
  assert.match(dash, /\.kpi-mini-label \{/);
  assert.match(dash, /\.pre-due-reminders-table th/);
  assert.match(dash, /\.fdt-table \{[^}]*color: var\(--color-neutral-0\)/);
});
test('upsell contrast/tap, chart bg token, late fee 16px', () => {
  assert.match(dash, /\.upsell-offer-btn \{ background: var\(--ds-success\);[^}]*min-height: var\(--btn-min-h\)/);
  assert.match(dash, /\.staff-perf-svg-host \{ --chart-bg: var\(--surface-soft\); \}/);
  assert.match(dash, /\.late-fee-policy-grid input\[type="number"\][^}]*font-size: var\(--text-md\)/);
});
