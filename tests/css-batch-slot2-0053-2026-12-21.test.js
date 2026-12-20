// Slot2 CSS 0053 batch 2026-12-21 (16 counted): css-bug-log
// verified unfixed on main 03acf624, token-only, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const comp = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const pnl = readFileSync(new URL('../dashboard-pnl.js', import.meta.url), 'utf8');
const has = (s) => assert.ok(comp.includes(s), s);

test('0053: analytics chevron child-only, checkbox 18px', () => {
  has('.analytics-category>summary::after{');
  assert.ok(!comp.includes('.analytics-category summary::after{'));
  has('.analytics-panel label input[type="checkbox"]');
  has('width:18px;height:18px;min-height:18px');
});
test('0053: due recovery toggle tappable with flipping chevron', () => {
  has('.recovery-reasons summary{display:flex;align-items:center');
  has('.recovery-reasons[open] summary::after{transform:rotate(180deg)}');
});
test('0053: P&L badge colours ride flipping tokens', () => {
  for (const s of ['color: var(--ds-brand)', 'color: var(--ds-danger); padding: 2px 6px',
    'color: var(--muted)', 'color: var(--green); font-weight: 700;">(Selected)'])
    assert.ok(pnl.includes(s), s);
});
test('0053: report and modal tables styled, scroll inside', () => {
  has('.table-container{overflow-x:auto');
  has('.report-table{width:100%');
  has('.modal-table{width:100%');
});
test('0053: QA slider full width, KPI grid, home subtitle, small action', () => {
  has('.otdr-slider{width:100%');
  has('.otdr-kpi-summary-grid{display:grid;grid-template-columns:repeat(4,1fr)');
  has('.home-primary-actions .home-primary-subtitle{display:block');
  has('.small-action-btn{background:var(--surface);color:var(--ink)');
});
test('0053: receipt pill centred, aging fade mirror, badge token pair', () => {
  has('.recent-payment-actions-menu>summary{display:inline-flex;align-items:center;justify-content:center}');
  has('.aging-bucket-tabs-wrapper{scrollbar-width:none;mask-image:linear-gradient(to right, black 96%, transparent)');
  has('[dir="rtl"] .aging-bucket-tabs-wrapper{mask-image:linear-gradient(to left, black 96%, transparent)');
  has('.register-variance-badge.status-uncounted{background:var(--surface-soft);color:var(--muted)}');
});
