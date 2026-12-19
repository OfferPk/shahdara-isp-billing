// CSS batch slot-css-1657 (2026-12-19): 17 verified fixes from the CSS
// bug log. styles.css/dashboard.css/components.css are held by open PRs
// #2978/#2999/#3001, so fixes live in screen-router.css (loads after
// styles/dashboard/nav in the same layer), dark-contrast.css (dark
// cascade only) and bill-reminder.js injected MODAL_CSS. Token-only,
// no new hex, no important flag, weight-800 untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sr = readFileSync(new URL('../screen-router.css', import.meta.url), 'utf8');
const dc = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const br = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
const block = sr.slice(sr.indexOf('CSS batch 2026-12-19 (slot-css-1657)'));
assert.ok(block.length > 0, 'slot-css-1657 block present');

test('first-run banner is a styled card with reset type/list margins', () => {
  assert.match(block, /\.first-run-banner \{ margin: 0 0 var\(--space-4\); padding: var\(--space-4\); border-radius: var\(--ds-radius\); background: var\(--surface-soft\); color: var\(--ink\); \}/);
  assert.match(block, /\.first-run-empty h3 \{ margin: 0 0 var\(--space-2\);/);
  assert.match(block, /\.first-run-empty ul \{ margin: 0 0 var\(--space-3\);/);
});

test('first-run actions wrap with 44px buttons', () => {
  assert.match(block, /\.first-run-actions \{ display: flex; flex-wrap: wrap; gap: var\(--space-2\); \}/);
  assert.match(block, /\.first-run-actions button \{[^}]*min-height: 44px;/);
});

test('QC Saved pill uses the emerald-text token (3.30:1 -> 5.48:1 light)', () => {
  assert.match(block, /\.osb-saved-badge \{ color: var\(--qc-emerald-text\); \}/);
});

test('expense and bill voucher selects meet the 44px tap floor', () => {
  assert.match(block, /\.expense-voucher-controls \.expense-voucher-select \{ min-height: 44px; \}/);
  assert.match(block, /\.bill-voucher-controls \.bill-voucher-select, \.bill-voucher-controls \.bill-voucher-month-input \{ min-height: 44px; \}/);
});

test('recovery WhatsApp summary is a 44px tap target', () => {
  assert.match(block, /\.recovery-whatsapp-toggle summary \{ min-height: 44px; \}/);
});

test('QC standing-instruction host has no browser margins', () => {
  assert.match(block, /\.sin-standing-line \{ margin: 0; \}/);
});

test('overdue WhatsApp and Collect pills gain a 44px hit area', () => {
  assert.match(block, /\.overdue-wa-link, \.overdue-collect-link \{ position: relative; \}/);
  assert.match(block, /\.overdue-wa-link::after, \.overdue-collect-link::after \{ content: ''; position: absolute; inset: calc\(var\(--space-1-5\) \* -1\) 0; \}/);
});

test('split-receipt grid cannot push the Area select past the card', () => {
  assert.match(block, /\.qc-receipt-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(block, /\.qc-receipt-item \{ min-width: 0; \}/);
  assert.match(block, /\.qc-receipt-grid \.qc-area-select \{ min-width: 0; max-width: 100%; \}/);
});

test('recovery card reserves its real rendered height', () => {
  assert.match(block, /@media screen \{ \.recovery-customer-card \{ contain-intrinsic-size: auto 240px; \} \}/);
});

test('QC WhatsApp icon link gains a 44px hit area', () => {
  assert.match(block, /\.qc-wa-icon::before \{ content: ''; position: absolute; inset: calc\(var\(--space-2\) \* -1\) calc\(var\(--space-0-5\) \* -1\); \}/);
});

test('modal controls bar wraps instead of pushing buttons off-card', () => {
  assert.match(block, /\.modal-controls-bar \{ flex-wrap: wrap; gap: var\(--space-2\); \}/);
});

test('fast-search count badge background flips in dark mode', () => {
  assert.match(block, /\.fcs-count-badge \{ background: var\(--color-slate-100\); \}/);
});

test('prelock WhatsApp button is excluded from dark secondary sweeps', () => {
  assert.equal(dc.split(':not(.td-prelock-btn)').length - 1, 2);
});

test('primary-button summary keeps its dark label colour', () => {
  assert.match(dc, /\[data-theme="dark"\] summary:not\(\.help-icon\):not\(\.primary-button\) \{ color: var\(--dk-muted\); \}/);
});

test('bill reminder text button uses the flipping green token', () => {
  assert.match(br, /\.bill-reminder-wa\{[^}]*border:1px solid var\(--green\);background:transparent;color:var\(--green\);/);
});
