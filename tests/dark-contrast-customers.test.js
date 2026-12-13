import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Text-level guards for the dark-mode customer-card fix: dark-contrast.css must
// keep dark rules for the surfaces that styles.css paints light. The matching
// behavioural checks live in tests/e2e/dark-mode-customers.spec.mjs.
const css = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const darkRule = (selectorPattern) => new RegExp(`\\[data-theme="dark"\\][^}]*${selectorPattern}[^]*?\\{[^}]*\\}`, 'm');

test('dark-contrast gives the customer card body a dark surface', () => {
  assert.match(css, /\[data-theme="dark"\] \.customer-select\.customer-profile-card-open \{[^}]*background:[^}]*--dk-surface/);
});

test('dark-contrast keeps the selected customer card distinct', () => {
  assert.match(css, /\[data-theme="dark"\] \.customer-select\.customer-profile-card-open\[aria-current="true"\] \{[^}]*background:/);
});

test('dark-contrast darkens the service-choice chips and their state variants', () => {
  assert.match(css, /\[data-theme="dark"\] \.service-choice \{[^}]*background:[^}]*--dk-surface-2/);
  assert.match(css, /\[data-theme="dark"\] \.service-choice-active \{[^}]*background:/);
  assert.match(css, /\[data-theme="dark"\] \.service-choice-offline \{[^}]*background:/);
});

test('dark-contrast darkens the archived unarchive button', () => {
  assert.match(css, /\[data-theme="dark"\] \.archived-unarchive-button \{[^}]*background:[^}]*--dk-surface-2/);
});

test('dark-contrast gives the health-row tenure a readable blue', () => {
  // 2026-12-02 user decision ("6 mos / 7 mos" polish): the tenure is
  // bold blue in light mode, unreadable on a dark card — it takes the
  // existing dark blue text token var(--color-info-strong), no new hex.
  assert.match(css, /\[data-theme="dark"\] \.customer-card-pill-row--spread \.customer-card-tenure-pill \{[^}]*color:\s*var\(--color-info-strong\)/);
});

test('dark-contrast has a billing badge variant for status-partial', () => {
  assert.match(css, /\[data-theme="dark"\] :is\(\.month-status, \.report-status, \.customer-billing-badge\)\.status-partial \{/);
});

test('dark-contrast drops the card health-reasons rule with the card reasons — the profile summary keeps its dark rules', () => {
  // Customers Cards Compact (B2) deleted the card's health-reasons
  // <details> and its dark rule with it. The profile still renders
  // the same reasons in its Billing tab (.customer-health-summary),
  // and THAT keeps dark treatment — pin the summary rules, not the
  // deleted card rule.
  assert.doesNotMatch(css, /\.customer-health-reasons/, 'no card health-reasons rule in dark-contrast.css');
  assert.match(css, /\[data-theme="dark"\] \.customer-health-summary summary,/);
  assert.match(css, /\[data-theme="dark"\] :is\(\.profile-summary-stat, \.current-bill-stat, \.customer-card-stat, \.customer-health-summary,/);
});

test('dark tokens live in tokens.css (#230) and dark-contrast still uses them', () => {
  // #230 moved the --dk-* definitions into tokens.css (single source of
  // truth); dark-contrast.css keeps consuming them via var().
  const tokens = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--dk-surface: #182d27/);
  assert.match(tokens, /--dk-ink: #e8f3ee/);
  assert.match(css, /var\(--dk-surface\)/);
});

test('dark-contrast gives the Outstanding bar a dark surface (7 enhancements item 3)', () => {
  // The bar is #fffbeb / #fde68a in light mode — unreadable on a dark
  // card. Its dark override uses the existing --dk-* tokens only
  // (no new dark hex — dark stays 8 (G42b)). G44f: flags demoted —
  // dark (0,2,0) beats the light (0,1,0) bar rule, no later sheet
  // mentions the class, so the win never needed the flag.
  assert.match(css, /\[data-theme="dark"\] \.customer-card-row \{[^}]*background: var\(--dk-surface-2\);[^}]*border-color: var\(--dk-line\);/);
});
