// December item31 components lane: table headers, mobile value
// rows and list indents ride logical sides so Urdu RTL mirrors
// them; LTR values are identical. Slot6 bulk-collect item31 is a
// separate lane; no parked PR is closed or superseded here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const body = (sel) => {
  const i = bare.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return bare.slice(i, bare.indexOf('}', i));
};
test('item31-1: table headers align to inline start', () => {
  assert.match(body('.ds-table-card th'), /text-align: start;/);
  assert.match(body('.monthly-report-table th, .monthly-report-table td'), /text-align: start;/);
  assert.match(body('.mmx-table th[scope="row"]'), /text-align: start;/);
});
test('item31-2: mobile value rows align to inline start', () => {
  for (const sel of ['.shop-settlement-card p strong', '.month-end-wizard-rows p strong',
    '.billing-cycle-totals p strong', '.complaint-register-card p strong',
    '.upstream-sla-card p strong']) {
    const hits = [...bare.matchAll(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*text-align: (\\w+);', 'g'))];
    assert.ok(hits.some((h) => h[1] === 'start'), sel);
    assert.ok(!hits.some((h) => h[1] === 'left'), sel);
  }
});
test('item31-3: list indents ride padding-inline-start, values kept', () => {
  assert.match(body('.billing-cycle-skipped'), /padding-inline-start: var\(--space-5\);/);
  assert.match(body('.profile-custody-checklist ul'), /padding-inline-start: var\(--space-5\);/);
  assert.match(body('.hardware-recovery-entry ul'), /padding-inline-start: var\(--space-5\);/);
  assert.match(body('.void-payment-effects'), /padding-inline-start: var\(--space-5\);/);
  assert.match(body('.wallet-ledger-dup ul'), /padding-inline-start: 18px;/);
  for (const sel of ['.billing-cycle-skipped', '.profile-custody-checklist ul',
    '.hardware-recovery-entry ul', '.void-payment-effects', '.wallet-ledger-dup ul']) {
    assert.ok(!body(sel).includes('padding-left'), sel);
  }
});
