import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const components = read('components.css');
test('slot2 0557: recent payments menu open wraps full width', () => {
  assert.ok(components.includes('.recent-payment-row:has([open]){flex-wrap:wrap}'));
  assert.ok(components.includes('.recent-payment-row:has([open]) .recent-payment-right{flex:1 1 100%;min-width:0}'));
  assert.ok(components.includes('.recent-payment-row:has([open]) .recent-payment-actions{max-width:100%;justify-content:flex-start;align-self:stretch}'));
});
test('slot2 0557: fusion and staff chart tokens defined', () => {
  const splice = read('dashboard-splice.js');
  assert.ok(!splice.includes('--card-subtle,'));
  assert.ok(splice.includes('var(--bg-card-subtle)'));
  const staff = read('dashboard-staff-performance.js');
  assert.ok(!staff.includes('--chart-bg'));
  assert.ok(staff.includes('fill="var(--surface-soft)"'));
});
test('slot2 0557: photo heading and payment table markup', () => {
  assert.ok(read('photo-hisaab-scanner.js').includes('<div class="modal-heading"><h2 class="modal-title">'));
  assert.ok(read('payment-confirmation.js').includes('<div class="modal-table-scroll-wrapper"><table class="payment-confirmations-table data-table">'));
});
test('slot2 0557: checkbox exemptions and eyebrow token', () => {
  assert.ok(read('bulk-collect.css').includes('min-height: 22px; flex: none; padding: 0'));
  assert.ok(components.includes('.group-billing-member input { width: 20px; height: 20px; min-height: 20px;'));
  const index = read('index.html');
  assert.equal((index.match(/class="eyebrow" style="color: var\(--green\)/g) || []).length, 9);
  assert.ok(!index.includes('class="eyebrow" style="color: var(--accent'));
});
test('slot2 0557: picker, badge, dark, hit-area and legend rules', () => {
  for (const s of [
    '.expense-picker-trigger.expense-picker-trigger{display:flex',
    '.sim-delta-badge.badge-success{background:var(--ds-success-bg);color:var(--ds-success)}',
    '.sim-delta-badge.badge-danger{background:var(--ds-danger-bg);color:var(--ds-danger)}',
    '[data-theme="dark"] .vel-delta-up{color:var(--ds-success)}',
    '[data-theme="dark"] .recovery-whatsapp-row label{color:var(--dk-muted)}',
    ".overheads-due-post::after{content:'';position:absolute;inset:-8px -4px}",
    ".qc-keypad-toggle::before{content:'';position:absolute;inset:-6px 0}",
    '.mom-growth-modal .chart-legend span::before{content:none}',
  ]) assert.ok(components.includes(s), s);
});
