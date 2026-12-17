// December item29 (Expenses Upstream + selects + overheads, fresh
// re-derive in the components lane): five components.css fixes. The
// parked menu-emoji PR stays open — its nav/index lanes were busy,
// so this is not a replacement for it and does not close it. Pins
// keep each fix from silently regressing; the styles.css originals
// stay untouched (Naming-B lane), so the scoped components.css
// rules must keep winning.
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
const app = read('app.js');

test('item29-1 upstream mobile card maps its own column order', () => {
  // Upstream rows are date/amount/bill-month/method/note/status/
  // actions; the shared expenses card grid made the bill month the
  // rose amount headline. The upstream-scoped areas name amount,
  // status, date, method, month and notes correctly.
  assert.match(app, /<th scope="col">Payment date<\/th><th scope="col">Amount<\/th><th scope="col">Bill month<\/th>/);
  assert.match(components,
    /#expensesView #upstreamPanel \.table-scroll tbody tr \{ grid-template-areas: "amount status" "date method" "month notes" "actions actions"; \}/);
  assert.match(components,
    /#upstreamPanel \.table-scroll tbody td:nth-child\(2\) \{ grid-area: amount; font-size: 15px; font-weight: 700; color: var\(--qc-rose-text\);/);
  assert.match(components,
    /#upstreamPanel \.table-scroll tbody td:nth-child\(3\) \{ grid-area: month; font-size: 12px; font-weight: 600; color: var\(--muted\);/);
  assert.match(components,
    /#upstreamPanel \.table-scroll tbody td:nth-child\(6\) \{ grid-area: status;/);
  assert.match(components,
    /#upstreamPanel \.table-scroll tbody td:nth-child\(7\) \{ grid-area: actions; display: flex; justify-content: flex-end;/);
  // The shared expenses card rule it overrides is still there.
  assert.match(styles, /#expensesView \.table-scroll tbody td:nth-child\(3\) \{/);
});

test('item29-2 month/provider selects flip with the theme', () => {
  assert.match(components,
    /\.payroll-month-label select \{ background: var\(--surface\); border-color: var\(--line\); \}/);
  // Light values are unchanged; both tokens flip in dark.
  assert.match(tokens, /--surface: var\(--color-neutral-0\);/);
  assert.match(tokens, /--surface: var\(--dk-bg\);/);
});

test('item29-3 overheads amount/date inputs have a themed surface', () => {
  assert.match(components,
    /\.overheads-template-row label \{ display: grid; gap: var\(--space-1\); font-size: 13px; font-weight: 600; color: var\(--ink\); \}/);
  assert.match(components,
    /\.overheads-template-row input \{ width: 100%; min-height: 44px; padding: 9px var\(--space-3\); border: var\(--border-width\) solid var\(--line\); border-radius: var\(--radius-md\); background: var\(--surface\); color: var\(--ink\); font-size: 16px; \}/);
});

test('item29-4 selected source chip label reads on the dark green', () => {
  assert.match(components,
    /\[data-theme="dark"\] \.expense-source-chip\.is-active, \[data-theme="dark"\] \.defaulter-collect-btn \{ color: var\(--dk-bg\); \}/);
});

test('item29-5 Due List Collect label reads on the dark green', () => {
  // Same pairing as item29-4, pinned separately so dropping one
  // selector from the shared rule fails loudly.
  const rule = components.match(/\[data-theme="dark"\] [^{]*\.defaulter-collect-btn[^{]*\{ color: var\(--dk-bg\); \}/);
  assert.ok(rule, 'dark Collect rule present');
  assert.match(styles, /\.defaulter-collect-btn \{[^}]*background: var\(--green\);/s);
});

test('item29-6 no new hex and no weight-800 in the item29 block', () => {
  const start = components.indexOf('December item29');
  const end = components.indexOf('Part 3 — Pending Actions', start);
  assert.ok(start >= 0 && end > start);
  const block = components.slice(start, end);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(block, /font-weight: 800/);
});
