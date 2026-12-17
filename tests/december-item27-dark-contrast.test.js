// December item27 (slot6 fresh re-derive): five dark-mode leaks from
// the css bug log, fixed in dark-contrast.css only (loaded last,
// @layer screens) so the styles/components/dashboard lanes stay free.
// Token-only, no new hex, no weight-800.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('December item27'));
assert.ok(block.length > 0, 'item27 block present');

test('native controls follow the dark theme on screen', () => {
  assert.match(block, /@media screen \{\s*\[data-theme="dark"\] \{ color-scheme: dark; \}/);
});

test('due list amount uses the flipping danger token in dark', () => {
  assert.match(block, /\[data-theme="dark"\] \.defaulter-card-due strong \{ color: var\(--ds-danger\); \}/);
});

test('quick collect settled amount uses the flipping success token in dark', () => {
  assert.match(block, /\[data-theme="dark"\] \.qc-due-val\.qc-val-settled \{ color: var\(--ds-success\); \}/);
});

test('quick collect non-priority due amount uses the flipping warning token', () => {
  assert.match(block, /\[data-theme="dark"\] \.qc-due-val:not\(\.qc-val-settled\) \{ color: var\(--ds-warning\); \}/);
});

test('fixed overheads inputs get a dark surface so typed text reads', () => {
  assert.match(block, /\.overheads-template-row label \{ display: grid;/);
  const input = block.match(/\.overheads-template-row input \{([^}]*)\}/)[1];
  assert.match(input, /background: var\(--dk-surface\)/);
  assert.match(input, /color: var\(--dk-ink\)/);
  assert.match(input, /border: 1px solid var\(--dk-line\)/);
  assert.match(input, /min-height: 2\.75rem/);
  assert.match(input, /font-size: 1rem/);
});

test('item27 block carries no hex literal and no weight-800', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no hex');
  assert.ok(!/font-weight:\s*800/.test(block), 'no weight-800');
});
