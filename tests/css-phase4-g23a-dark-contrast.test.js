// CSS Phase 4 G23a: dark-contrast !important backgrounds must not kill
// component hover/state rules. Audit of every background !important rule
// in dark-contrast.css against hover rules in the other sheets found:
// the 14-member secondary/toggle group, the danger text button, the
// WhatsApp buttons, the QC success WA button and the receipt actions
// all had dead dark hover; the receipt rule also lacked the .tx-details
// exclusion its own comment claimed, beating payments-list.css dark
// base + hover inside .tx-details. Rules with no state rule anywhere
// (status badges, chips, help-icon, customer-card-row, qc-speed-pill,
// profile-tabs unselected, service-choice states) need no exclusion.
// Also: payments-list app-confirm-input 13px -> 16px (G12 leftover; the
// inner input inherits, so both label and field reach 16px).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dark = readFileSync(join(root, 'dark-contrast.css'), 'utf8');
const payments = readFileSync(join(root, 'payments-list.css'), 'utf8');

test('G23a: receipt actions exclude .tx-details and regain outside hover', () => {
  assert.ok(dark.includes(
    '[data-theme="dark"] :is(.receipt-whatsapp-action, .receipt-phone-help):not(.tx-details *) {',
  ), 'base rule excludes .tx-details');
  assert.ok(dark.includes(
    '[data-theme="dark"] :is(.receipt-whatsapp-action, .receipt-phone-help):not(.tx-details *):hover',
  ), 'outside hover rule present');
  // The payments-list dark pair the exclusion restores stays intact.
  assert.ok(payments.includes(
    '[data-theme="dark"] .tx-details :is(.receipt-phone-help, .receipt-whatsapp-action):hover',
  ), 'payments-list tx-details hover intact');
});

test('G23a: secondary/toggle group and danger button regain dark hover', () => {
  // slot-css-1657: the sweep also excludes .td-prelock-btn so the Top
  // Defaulters prelock WhatsApp primary keeps its green in dark.
  assert.ok(dark.includes(':not([aria-current="page"]):not(.td-prelock-btn):hover {'),
    'group hover rule present');
  assert.ok(dark.includes(
    // G44h demoted the danger hover flag (no rival hover rule).
    '[data-theme="dark"] .text-button.danger:hover { background: var(--ds-danger-bg); }',
  ), 'danger hover rule present');
});

test('G23a: WhatsApp buttons regain dark hover', () => {
  assert.ok(dark.includes(
    '[data-theme="dark"] #quickCollectModal.qc-success-open .qc-wa-btn:hover',
  ), 'QC WA hover present');
  assert.ok(dark.includes('#remindPendingBtn, .remind-pending-btn):hover'),
    'generic WhatsApp hover present');
});

test('G23a: every new hover rule sits inside a hover guard', () => {
  const hovers = dark.match(/:hover/g) || [];
  const guards = dark.match(/@media \(hover: hover\)/g) || [];
  assert.equal(hovers.length, guards.length,
    'one guard block per hover rule, none unguarded');
});

test('G23a: app-confirm-input reaches 16px, no sub-16 input rule returns', () => {
  assert.match(payments, /\.app-confirm-input \{[^}]*font-size: var\(--text-md\);/); // --text-md is 16px (Plan A token rule)
  assert.doesNotMatch(payments, /\.app-confirm-input \{[^}]*font-size: 13px;/);
});
