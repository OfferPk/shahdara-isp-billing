// CSS QC refill batch 2026-12-19 (slot-qc-css-refill2238): 10 verified
// fixes from the CSS bug log tail. Lane components.css (loads after
// styles/ui-feedback/dark-contrast, same screens layer; #3059 holds
// ui-feedback and #3060 holds styles). Token-only, no new hex, no new
// important flag, weight-800 untouched. Medium due + search placeholder
// are already in #3059 and are not repeated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('QC CSS refill batch 2026-12-19'));
assert.ok(block.length > 0, 'refill block present');

test('QC receipt phone link hit area reaches 44px', () => {
  assert.match(block, /\.qc-phone-link\{position:relative\}/);
  assert.match(block, /\.qc-phone-link::before\{content:"";position:absolute;inset:-10px -2px\}/);
});
test('QC picker medium due badge uses ds-warning (3.07 -> 4.84 light)', () => {
  assert.match(block, /\.qos-due-badge--medium\{color:var\(--ds-warning\)\}/);
});
test('dashboard audit help buttons keep 28px visual, 44px hit', () => {
  assert.match(block, /\.upsell-header \.help-info-btn,\.revleak-header \.help-info-btn,\.winback-header \.help-info-btn,\.hwaudit-header \.help-info-btn\{position:relative\}/);
  assert.match(block, /\.hwaudit-header \.help-info-btn::before\{content:"";position:absolute;inset:-8px\}/);
});
test('billing guidance tooltip anchors to the heading', () => {
  assert.match(block, /\.dashboard-heading\{position:relative\}/);
  assert.match(block, /\.dashboard-actions \.help-tip\{position:static\}/);
});
test('late fee checkboxes are 18px, not stretched 44px', () => {
  assert.match(block, /\.late-fee-modal input\[type="checkbox"\]\{width:18px;height:18px;min-height:18px;flex:none;accent-color:var\(--green\)\}/);
});
test('saad drawer checkbox is 18px and its label flexes', () => {
  assert.match(block, /\.saad-visits-form input\[type="checkbox"\],\.lineman-payout-drawer input\[type="checkbox"\]\{width:18px;height:18px;min-height:18px;flex:none;accent-color:var\(--green\)\}/);
  assert.match(block, /\.saad-visits-form label:has\(>input\[type="checkbox"\]\)\{display:flex;align-items:center;gap:var\(--space-2\)\}/);
});
test('lineman drawer checkbox is 18px, not stretched 44px', () => {
  assert.match(block, /\.lineman-payout-drawer input\[type="checkbox"\]\{width:18px;height:18px;min-height:18px;flex:none;accent-color:var\(--green\)\}/);
});
test('collection velocity bar is visible in dark', () => {
  assert.match(block, /\[data-theme="dark"\] \.vel-row-bar-fill\{background:var\(--dk-accent\)\}/);
});
test('overheads stale warning is excluded from the dark small sweep', () => {
  const dark = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
  assert.match(dark, /\.cp-hint\):not\(\.overheads-stale\):not\(:is\(button,/);
});
test('overheads stale warning wins specificity in light', () => {
  assert.match(css, /\.overheads-posting-row \.overheads-stale \{ color: var\(--color-overdue\); overflow-wrap: anywhere; \}/);
});
