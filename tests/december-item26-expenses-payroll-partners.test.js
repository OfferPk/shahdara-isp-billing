// December item26 (Expenses Payroll + Partners, fresh re-derive):
// five components.css fixes. Pins keep each fix from silently
// regressing; the styles.css originals stay untouched (Naming-B
// lane), so the scoped components.css rules must keep winning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(rootDir, f), 'utf8');
const components = read('components.css');
const styles = read('styles.css');
const tokens = read('tokens.css');

test('item26-1 payroll date row background flips with the theme', () => {
  assert.match(components,
    /\.payroll-date-list li \{ background: var\(--surface-soft\); \}/);
  // The token has a dark value, unlike the pale literal it replaces.
  assert.match(tokens, /--surface-soft: #192d27;/);
});

test('item26-2 payroll date text uses the flipping emerald token', () => {
  assert.match(components,
    /\.payroll-date-list time \{ color: var\(--qc-emerald-text\); \}/);
  assert.match(tokens, /--qc-emerald-text: var\(--dk-accent\);/);
});

test('item26-3 payroll Remove is the soft-red styled button at 44px', () => {
  assert.match(components,
    /\.payroll-date-list \.delete-incident \{ background: var\(--ds-footer-bad\); color: var\(--ds-danger-strong\); border: var\(--border-width\) solid var\(--ds-danger-border\); border-radius: var\(--radius-xs\); padding: 0 var\(--space-3\); font-size: 12\.5px; font-weight: 600; min-height: 44px; cursor: pointer; \}/);
});

test('item26-4 partner ledger mobile card maps its own column order', () => {
  // The recorded-expenses card grid assumes date/category/amount;
  // partner rows are date/partner/type/amount/note/actions, so the
  // partner-scoped areas must name partner/type/amount correctly.
  assert.match(components,
    /#expensesView #partnersPanel \.table-scroll tbody tr \{ grid-template-areas: "partner amount" "date type" "notes notes" "actions actions"; \}/);
  assert.match(components,
    /#partnersPanel \.table-scroll tbody td:nth-child\(2\) \{ grid-area: partner; font-size: 14px; font-weight: 700;/);
  assert.match(components,
    /#partnersPanel \.table-scroll tbody td:nth-child\(3\) \{ grid-area: type; font-size: 12px; font-weight: 600; color: var\(--muted\);/);
  assert.match(components,
    /#partnersPanel \.table-scroll tbody td:nth-child\(4\) \{ grid-area: amount; font-size: 15px; font-weight: 700; color: var\(--qc-rose-text\);/);
  assert.match(components,
    /#partnersPanel \.table-scroll tbody td:nth-child\(6\) \{ grid-area: actions; display: flex; justify-content: flex-end;/);
  // The expenses card rule it overrides is still the shared one.
  assert.match(styles, /#expensesView \.table-scroll tbody td:nth-child\(3\) \{/);
});

test('item26-5 partner Edit/Delete buttons are styled at 44px', () => {
  assert.match(components,
    /#partnersPanel \[data-edit-partner-ledger\], #partnersPanel \[data-delete-partner-ledger\] \{ background: var\(--surface-soft\); color: var\(--ink\); border: var\(--border-width\) solid var\(--line\); border-radius: var\(--radius-xs\); padding: 0 var\(--space-3\); font-size: 12\.5px; font-weight: 600; min-height: 44px; cursor: pointer; \}/);
});

test('item26-6 no new hex and no weight-800 in the item26 block', () => {
  const start = components.indexOf('December item26');
  const end = components.indexOf('Part 3 — Pending Actions', start);
  assert.ok(start >= 0 && end > start);
  const block = components.slice(start, end);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(block, /font-weight: 800/);
});
