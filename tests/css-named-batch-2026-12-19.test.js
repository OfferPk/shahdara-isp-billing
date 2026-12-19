// CSS named-bug batch 2026-12-19 (slot-css-named-1856): 11 verified
// fixes from the CSS bug log. styles/dashboard/components/screen-router/
// dark-contrast are held by open PRs #2999/#3001/#3041, so fixes live in
// ui-feedback.css (loads after styles/dashboard, same @layer screens;
// components-cascade rules carry extra specificity). Token-only, no new
// hex, no important flag, weight-800 untouched. WhatsApp-fallback and
// Bill Reminder dark fixes are already in #3041 and are not repeated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../ui-feedback.css', import.meta.url), 'utf8');
const block = ui.slice(ui.indexOf('CSS named-bug batch 2026-12-19'));
assert.ok(block.length > 0, 'named-bug block present');

test('QC medium due uses ds-warning (3.07:1 -> 4.84:1 light)', () => {
  assert.match(block, /\.qc-customer-card\.qc2-priority--medium \.qc-due-val:not\(\.qc-val-settled\)\{color:var\(--ds-warning\)\}/);
});
test('QC low due uses qc-blue-text (3.84:1 -> 6.29:1 light)', () => {
  assert.match(block, /\.qc-customer-card\.qc2-priority--low \.qc-due-val:not\(\.qc-val-settled\)\{color:var\(--qc-blue-text\)\}/);
});
test('QC high due uses ds-danger (4.41:1 -> 5.91:1 light)', () => {
  assert.match(block, /\.qc-customer-card\.qc2-priority--high \.qc-due-val:not\(\.qc-val-settled\)\{color:var\(--ds-danger\)\}/);
});
test('dues recovery help tooltip anchors to the heading, not the icon', () => {
  assert.match(block, /#duesRecoveryPanel \.table-heading\{position:relative\}/);
  assert.match(block, /#duesRecoveryPanel \.reports-status-help\{position:static\}/);
});
test('pre-lock row reserves its real height (48px -> 94px intrinsic)', () => {
  assert.match(block, /\.prelock-list \.prelock-row\{contain-intrinsic-size:auto 94px\}/);
});
test('win-back row stacks on phone so the name is not squeezed', () => {
  assert.match(block, /@media \(max-width:620px\)\{[^}]*\.winback-list \.winback-item\{flex-wrap:wrap\}/s);
  assert.match(block, /\.winback-list \.winback-row\{flex:1 1 100%\}/);
});
test('win-back offer is a 44px tap target', () => {
  assert.match(block, /\.winback-list \.winback-offer-btn\{display:inline-flex;align-items:center;min-height:var\(--btn-min-h\);white-space:normal\}/);
});
test('QC search placeholder fits with the mic shown', () => {
  assert.match(block, /#quickCollectModal #quickCollectSearchInput::placeholder\{font-size:var\(--text-tab\)\}/);
});
test('collection target controls wrap so Clear is not clipped', () => {
  assert.match(block, /\.target-controls-bar \.target-control-item\{flex-wrap:wrap;min-width:0\}/);
  assert.match(block, /\.target-control-item \.target-input-wrapper\{flex-wrap:wrap;min-width:0\}/);
  assert.match(block, /\.target-input-wrapper input\{flex:1 1 40%;min-width:0;width:auto\}/);
});
test('expenses sort indicator is visible in dark', () => {
  assert.match(block, /\[data-theme="dark"\] #expensesView \.sort-indicator\{color:var\(--color-emerald-light\)\}/);
});
test('recovery customer count wraps inside its card', () => {
  assert.match(block, /\.recovery-summary-stat \.recovery-summary-customers\{font-weight:500;letter-spacing:0;text-transform:none;color:var\(--ds-muted\);white-space:normal;line-height:var\(--leading-1-3\)\}/);
});
