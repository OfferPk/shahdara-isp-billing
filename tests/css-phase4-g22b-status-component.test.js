// CSS Phase 4 G22b (4e-1): shared .ds-status component + first migration.
// - .ds-status + 4 token variants (paid/baqaya/overdue/waada) defined in
//   components.css, token-only, no hex.
// - First components-local migration: ticket status/warning badges,
//   fix-collect badge and sla-badge colours ride the ds-status variants;
//   their legacy colour rules are gone (geometry unchanged).
// - Field-mode selected customer is already green (4d-3 half done) —
//   pinned here so the selected-green programme cannot regress it.
//   The styles-lane blue selected row is G22c, not this PR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'components.css'), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const ruleBody = (selector) => {
  const at = bare.indexOf(selector);
  assert.ok(at > -1, `components.css missing ${selector}`);
  const open = bare.indexOf('{', at);
  const close = bare.indexOf('}', open);
  return bare.slice(open + 1, close);
};

test('G22b .ds-status base: icon+word geometry, token-only', () => {
  const body = ruleBody('.ds-status,');
  for (const decl of [
    'font-size: var(--text-xs)', 'font-weight: 700',
    'border-radius: var(--radius-pill)',
    'padding: var(--space-1) var(--space-2)',
    'display: inline-flex', 'align-items: center', 'gap: var(--space-1)',
  ]) assert.ok(body.includes(decl), `.ds-status base missing ${decl}`);
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(body), '.ds-status base must not hard-code hex');
  const icon = ruleBody('.ds-status svg');
  assert.ok(icon.includes('width: 14px') && icon.includes('height: 14px'),
    '.ds-status icon slot is one fixed size');
});

test('G22b four variants ride existing tokens with dark values', () => {
  const paid = ruleBody('.ds-status--paid,');
  assert.ok(paid.includes('background: var(--ds-success-bg)'));
  assert.ok(paid.includes('color: var(--ds-success)'));
  const baqaya = ruleBody('.ds-status--baqaya,');
  assert.ok(baqaya.includes('background: var(--ds-warning-bg)'));
  assert.ok(baqaya.includes('color: var(--ds-warning)'));
  const overdue = ruleBody('.ds-status--overdue');
  assert.ok(overdue.includes('background: var(--ds-danger-bg)'));
  assert.ok(overdue.includes('color: var(--ds-danger)'));
  const waada = ruleBody('.ds-status--waada,');
  assert.ok(waada.includes('background: var(--color-info-bg)'));
  assert.ok(waada.includes('color: var(--color-info-strong)'));
});

test('G22b first migration: legacy classes grouped onto variants', () => {
  // Grouped selectors at the definition site (top of file).
  // G22d slice 2 appended the payment-row badge cluster to these groups.
  assert.ok(bare.includes('.ds-status--paid, .ticket-status-resolved, .wallet-ledger-badge.verified,'));
  assert.ok(bare.includes('.ds-status--baqaya, .ticket-status-open, .ticket-warning-badge, .fix-collect-badge, .sla-badge,'));
  assert.ok(bare.includes('.ds-status--waada, .ticket-status-progress, .mac-oui-badge'));
  assert.ok(bare.includes('.ds-status, .ticket-status-badge, .ticket-warning-badge, .fix-collect-badge, .sla-badge,'));
  // Legacy rules are gone: each migrated class now appears ONLY in the
  // grouped ds-status selectors at the top of the file, plus the
  // G31d forced-colors/prefers-contrast family edges at EOF
  // (sla-badge also
  // keeps its geometry + border rules at the SISP-84 site).
  const count = (s) => bare.split(s).length - 1;
  assert.equal(count('.ticket-status-resolved'), 1);
  assert.equal(count('.ticket-status-open'), 1);
  assert.equal(count('.ticket-status-progress'), 1);
  assert.equal(count('.ticket-warning-badge'), 4);
  assert.equal(count('.fix-collect-badge'), 4);
  assert.equal(count('.sla-badge'), 6);
  // sla-badge keeps only its border locally so geometry is unchanged.
  // G13x6: the 1px width rides var(--border-width) (exactly
  // 1px); the warning-border colour token is unchanged.
  assert.ok(bare.includes('.sla-badge { border: var(--border-width) solid var(--ds-warning-border); }'));
  // Priority badges are not status variants — untouched.
  assert.ok(bare.includes('.ticket-priority-urgent {'));
  assert.ok(bare.includes('.ticket-priority-badge {'));
});

test('G22b field-mode selected customer stays green (4d-3 pin)', () => {
  const body = ruleBody('.field-mode-customer-btn.is-selected');
  assert.ok(body.includes('border-color: var(--green)'));
  assert.ok(body.includes('background: var(--mint)'));
});
