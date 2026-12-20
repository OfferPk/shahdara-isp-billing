// Slot2 CSS batch 2026-12-20 21:30 PKT, 10 counted fixes from
// css-bug-log. Scope Quick Collect, Due List, Expenses, Dashboard.
// Token-only, no new hex, weight-800 untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const comp = readFileSync(new URL('../components.css', import.meta.url), 'utf8');

test('1 QC Step 2 full customer name wraps, payable box fixed', () => {
  assert.ok(comp.includes('.qc-active-cust-bar{align-items:flex-start}'));
  assert.ok(comp.includes('.qc-head-name{flex:1 1 auto;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:break-word}'));
  assert.ok(comp.includes('.qc-head-due-box{flex:none}'));
});
test('2 QC more-options summary chevron flips when open', () => {
  assert.ok(comp.includes('.qc-more-options-summary::after,.qc-override-summary::after{content:"\\2304";margin-inline-start:auto;color:var(--muted);transition:transform var(--motion-fast) ease}'));
  assert.ok(comp.includes('.qc-more-options[open]>.qc-more-options-summary::after'));
});
test('3 QC override summary chevron flips when open', () => {
  assert.ok(comp.includes('.qc-override-details[open]>.qc-override-summary::after{transform:rotate(180deg)}'));
});
test('4 QA slider label row wraps, Reset stays in modal', () => {
  assert.ok(comp.includes('.otdr-slider-label-row{flex-wrap:wrap;row-gap:var(--space-2)}'));
});
test('5 Due card rank contrast token', () => {
  assert.ok(comp.includes('.defaulter-card-rank{color:var(--muted)}'));
});
test('6 Due card ID pill contrast token', () => {
  assert.ok(comp.includes('.defaulter-card-id-pill{color:var(--muted)}'));
});
test('7 Jump to Mohalla select on 16px floor', () => {
  assert.ok(comp.includes('.area-analytics-jump-select{font-family:inherit;font-size:var(--text-md)}'));
});
test('8 Charts badge one line, title squeezes', () => {
  assert.ok(comp.includes('.home-collapsible-summary .collapsible-badge{flex:none;white-space:nowrap}'));
  assert.ok(comp.includes('#dashboardChartsTitle{min-width:0}'));
});
test('9 analytics category summary chevron flips when open', () => {
  assert.ok(comp.includes('.analytics-category>summary::after{content:"\\25be";position:absolute;inset-inline-end:var(--space-3);color:var(--muted);transition:transform var(--motion-fast) ease}'));
  assert.ok(comp.includes('.analytics-category[open]>summary::after{transform:rotate(180deg)}'));
});
test('10 payroll paid label Urdu joins kept in RTL', () => {
  assert.ok(comp.includes('[dir="rtl"] .payroll-paid-strip .payroll-paid-label,.lang-ur .payroll-paid-strip .payroll-paid-label{letter-spacing:normal}'));
});
