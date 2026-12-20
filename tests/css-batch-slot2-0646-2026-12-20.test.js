import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const components = read('components.css');
test('slot2 0646: provider, profile tab/delete, avatar, connection dark tokens', () => {
  for (const s of [
    'background:var(--surface-soft);color:var(--ink);font-size:11px}',
    '.profile-tab-button[aria-selected=true]{border-color:var(--ds-brand);background:var(--ds-brand);color:var(--surface)',
    'background:var(--ds-danger-strong);color:var(--surface);font-size:14px',
    '.customer-select[aria-current=true] .avatar{background:var(--mint);color:var(--green)}',
    'background:var(--ds-success-bg);color:var(--ink);font:600 12px/1.3',
  ]) assert.ok(styles.includes(s), s);
});
test('slot2 0646: QC badge and amber warning light contrast tokens', () => {
  assert.ok(styles.includes('.qc2-badge--medium {\n  background: var(--qc-amber-soft-bg);\n  color: var(--ds-warning);'));
  assert.ok(styles.includes('.qc2-badge--low {\n  background: var(--qc-low-bg);\n  color: var(--qc-blue-text);'));
  assert.equal((styles.match(/background:var\(--qc-amber-soft-bg\);color:var\(--ds-warning\);font-size:12px/g) || []).length, 5);
  assert.ok(styles.includes('.new-customer-chip--amber{background:var(--qc-amber-soft-bg);color:var(--ds-warning)}'));
});
test('slot2 0646: business health dark surface and 44px action', () => {
  for (const s of [
    'border:1px solid var(--line);border-inline-start:4px solid #789184;border-radius:var(--radius-sm);background:var(--surface)',
    '.business-health-negative{border-inline-start-color:#b45a50;background:var(--ds-footer-bad)}',
    '.business-health-factor-head h4{margin:0;color:var(--ink)',
    '.business-health-action-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px',
    'color:var(--green);background:var(--mint)',
  ]) assert.ok(styles.includes(s), s);
});
test('slot2 0646: field select floor, home budget, area/search, urdu tracking', () => {
  assert.ok(components.includes('  padding: 0 var(--space-3);\n  font-size: var(--text-md);\n}\n.field-mode-panel'));
  assert.ok(styles.includes('background:var(--ds-success-bg);border-color:var(--color-success-border-soft);color:var(--ds-success)}'));
  assert.ok(styles.includes('background:var(--ds-footer-bad);border-color:var(--color-danger-border-soft);color:var(--ds-danger-strong)}'));
  assert.ok(styles.includes('td{background:var(--surface-soft);color:var(--muted)}'));
  assert.ok(styles.includes('background:var(--surface-soft);border-radius:11px;display:flex;align-items:center;gap:9px;padding:0 12px;color:var(--muted)'));
  assert.ok(components.includes('[dir="rtl"] :is(.more-menu-section-label,.profile-info-group h4,.home-budget-item-category)'));
  assert.ok(components.includes('.home-budget-item-actions button::after{content:"";position:absolute;inset:-6px 0}'));
});
