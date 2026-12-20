// Slot2 CSS next batch 2026-12-20: 14 counted fixes from css-bug-log
// (title wrap, priority pills, staff/revenue total contrast, escalation
// table, SMS slip, partner delete, tag modal scroll, help popover,
// photo close form, expenses order, sim footer, golden name, chart
// empty state, data tables). Token-only, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const staff = readFileSync(new URL('../dashboard-staff-performance.js', import.meta.url), 'utf8');
const pins = [
  '#topDefaultersModal .billing-modal-header h2,#topDefaultersModal .urdu-subtitle{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}',
  '.recovery-priority-pills{flex-wrap:wrap;overflow-x:visible}',
  '.escalation-ladder-table{min-width:560px;width:100%;border-collapse:collapse;font-size:var(--text-xs)}',
  '#escalationLadderBody{overflow-x:auto;overscroll-behavior:contain}',
  '.reminder-modal-actions a.secondary-button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;text-decoration:none}',
  '#partnersPanel [data-delete-partner-ledger]{background:var(--ds-footer-bad);color:var(--ds-danger-strong);border-color:var(--ds-danger-border)}',
  '#nctTagModal .nct-tag-card{padding-top:var(--space-1);padding-bottom:0;max-height:calc(100dvh - 64px)}',
  '#quickCollectModal .modal-heading>div.qc-help-popover{display:block}',
  '#photoHisaabDialog .modal-close-form{float:inline-end;width:auto;margin:0}',
  '#expensesLedgerPanel>.table-card:has(#expenseForm){order:0}',
  '.sim-modal-footer{flex-wrap:wrap;gap:var(--space-2-5)}',
  '.qc-meta-val.qc-customer-golden{color:var(--color-pending-ink)}',
  '[data-theme="dark"] #quickCollectModal .qc-meta-val.qc-customer-golden{color:var(--color-slate-900)}',
  '.chart-empty-state{color:var(--color-muted-ink);font-size:var(--text-xs);line-height:1.5;text-align:center;margin:auto;padding:var(--space-4) var(--space-3);overflow-wrap:anywhere}',
  '.data-table{border-collapse:collapse;font-variant-numeric:tabular-nums}',
];
pins.forEach((pin, i) => test(`slot2-css-next pin ${i + 1}`, () => assert.ok(css.includes(pin), pin)));
test('slot2-css-next staff total rides --green, no accent hex', () => {
  assert.ok(staff.includes('color: var(--green);">${formatPKR(spMoney(c.totalCollected)'));
  assert.ok(!staff.includes('var(--accent, #0e5b4d)'));
});
