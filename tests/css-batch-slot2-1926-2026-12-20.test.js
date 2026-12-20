// Slot2 CSS batch 2026-12-20 19:26 PKT — 13 fixes (10 visible, 3 cosmetic)
// from css-bug-log: Due List / Quick Collect / Dashboard only.
// Token-only, no new hex, weight-800 untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const comp = read('components.css');
const dash = read('dashboard.css');
const reminder = read('bill-reminder.js');

test('1 dues recovery help tooltip anchors to heading', () => {
  assert.ok(comp.includes('#duesRecoveryPanel .table-heading{position:relative}'));
  assert.ok(comp.includes('#duesRecoveryPanel .reports-status-help{position:static}'));
});
test('2 recovery summary customer count wins specificity, wraps', () => {
  assert.ok(styles.includes('.recovery-summary-stat .recovery-summary-customers{font-size:12px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--ds-muted);white-space:normal;overflow-wrap:anywhere;line-height:1.3}'));
});
test('3 winback offer button wraps at 44px on mobile', () => {
  assert.ok(dash.includes('@media (max-width:620px){.winback-item{flex-wrap:wrap}.winback-row{flex:1 1 100%}.winback-offer-btn{display:inline-flex;align-items:center;min-height:var(--btn-min-h);white-space:normal}}'));
});
test('4 QC medium due value contrast token', () => {
  assert.match(styles, /\.qc-customer-card\.qc2-priority--medium \.qc-due-val:not\(\.qc-val-settled\) \{\s*color: var\(--ds-warning\);/);
});
test('5 QC one-screen medium due badge contrast token', () => {
  assert.match(styles, /\.qos-due-badge--medium \{\s*background: var\(--qc-amber-soft-bg\);\s*color: var\(--ds-warning\);/);
});
test('6 QC one-screen high due badge contrast token', () => {
  assert.match(styles, /\.qos-due-badge--high \{\s*background: var\(--ds-footer-bad\);\s*color: var\(--ds-danger\);/);
});
test('7 recovery whatsapp fallback summary 44px tap target', () => {
  assert.ok(styles.includes('.recovery-whatsapp-toggle summary{display:flex;align-items:center;gap:6px;min-height:44px;'));
});
test('8 QC saved pill contrast token', () => {
  assert.match(styles, /\.osb-saved-badge \{[^}]*color: var\(--qc-emerald-text\);/);
});
test('9 prelock row reserved height matches wrapped row', () => {
  assert.match(comp, /\.prelock-row \{[^}]*contain-intrinsic-size: auto 94px;/);
});
test('10 bill reminder phone error uses danger token, no hard hex', () => {
  assert.ok(reminder.includes('.bill-reminder-phone-error{color:var(--ds-danger);'));
  assert.ok(!reminder.includes('.bill-reminder-phone-error{color:#b91c1c'));
});
test('11 share/digest summary chevron flips when open', () => {
  assert.ok(dash.includes(".home-share-menu-summary::after{content:'\\25be';margin-inline-start:auto;color:var(--muted);transition:transform var(--motion-slow) ease;}"));
  assert.ok(dash.includes('.home-share-menu[open] .home-share-menu-summary::after{transform:rotate(180deg)}'));
});
test('12 register uncounted badge contrast pair', () => {
  assert.match(styles, /\.register-variance-badge\.status-uncounted \{\s*background: var\(--surface-soft\);\s*color: var\(--muted\);/);
});
test('13 perf section spinner styled, motion-safe', () => {
  assert.ok(dash.includes('.perf-section-spinner{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-3);font-size:var(--text-sm);color:var(--muted);overflow-wrap: anywhere;}'));
  assert.ok(dash.includes('@media (prefers-reduced-motion:no-preference){.perf-section-spinner::before{animation:perf-section-spin var(--motion-spin) linear infinite;}}'));
});
