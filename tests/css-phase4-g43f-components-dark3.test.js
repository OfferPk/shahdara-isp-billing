// CSS Phase 4 G43f — components dark tail 3. Foreground
// overdue/paid text rules with no background of their own sat on
// flipping surfaces with non-flipping text tokens, so dark red and
// green text sat on dark surfaces. Dark twins ride the flipping
// ds-danger / ds-success text (the G43e pattern); light pairings
// are untouched. Border/background sites stay for a later slice.
// No new hex; components.css stays hex-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

const OVERDUE = ['.shop-settlement-split-hint.is-invalid', '.pon-cap-flag-red', '.splitter-port-dead-label', '.port-swap-error', '.dfib-core-missing', '.inventory-stock-card.inventory-low p strong', '.inventory-low-note span', '.wdm-matcher-warning span', '.daisy-chip-cycle', '.backup-checksum-note.checksum-unverified', '.backup-checksum-note.checksum-mismatch', '.custody-pending', '.payment-reassign-error', '.partner-settlement-receivable strong', '.overheads-stale', '.power-card .power-status-depleted', '.tool-custody-badge', '.uptime-current', '.status-session-line.is-offline', '.bci-status[data-kind="error"]', '.bci-attn', '.prelock-row-due strong', '.self-test-verdict--fail', '.self-test-row--fail .self-test-mark', '.self-test-detail', '.vel-delta-down', '.expense-budget-level--over', '.credit-transfer-error', '.system-health-card p strong.system-health-status-alert', '.speed-entry-status-error', '.bulk-tariff-error', '.owner-pin-error', '.manual-baqaya-total', '.additional-pending-total', '.manual-baqaya-stat strong'];
const PAID = ['.profile-polish-matched', '.power-card .power-status-ok', '.status-session-line.is-online', '.self-test-verdict--ok', '.self-test-row--ok .self-test-mark', '.vel-delta-up', '.expense-budget-level--ok', '.speed-entry-status-ok'];

test('G43f: overdue foreground text gets a dark twin', () => {
  const twin = '[data-theme="dark"] :is(' + OVERDUE.join(', ') + ') {\n  color: var(--ds-danger);\n}';
  assert.ok(code.includes(twin), 'overdue fg dark twin');
});

test('G43f: paid foreground text gets a dark twin', () => {
  const twin = '[data-theme="dark"] :is(' + PAID.join(', ') + ') {\n  color: var(--ds-success);\n}';
  assert.ok(code.includes(twin), 'paid fg dark twin');
});

test('G43f: light pairings are untouched', () => {
  for (const sel of OVERDUE) assert.ok(code.includes(sel), sel + ' present');
  for (const sel of PAID) assert.ok(code.includes(sel), sel + ' present');
  assert.ok(code.includes('color: var(--color-overdue)'), 'light overdue kept');
  assert.ok(code.includes('color: var(--color-paid)'), 'light paid kept');
});

test('G43f: census counts pinned', () => {
  assert.equal(OVERDUE.length, 35);
  assert.equal(PAID.length, 8);
});

test('G43f: no hex in components.css', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'hex-free');
});
