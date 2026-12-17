// Slot4 dark pills/buttons (css bug log 2026-12-18 02:32/02:52/03:20):
// three dark-mode leaks fixed in dark-contrast.css only (loaded last,
// @layer screens) so the styles/components/dashboard lanes stay free.
// Token-only, no new hex, no weight-800, no !important (census 30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('Slot4 dark pills/buttons'));
assert.ok(block.length > 0, 'slot4 dark block present');

test('collect button and selected source chip take dark text on bright green', () => {
  assert.match(block, /\[data-theme="dark"\] :is\(\.defaulter-collect-btn, \.expense-source-chip\.is-active\) \{ color: var\(--dk-bg\); \}/);
});

test('empty ops-card pill flips its background in dark at phone width', () => {
  assert.match(block, /@media \(max-width: 620px\) \{\s*\[data-theme="dark"\] \.ds-card-metric--empty \{ background: var\(--surface-soft\); \}\s*\}/);
});

test('PON capacity value pill flips its background in dark', () => {
  assert.match(block, /\[data-theme="dark"\] #dashboardPonCapacityValue \{ background: var\(--surface-soft\); \}/);
});

test('slot4 dark block carries no hex, no weight-800, no important flag', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no hex');
  assert.ok(!/font-weight:\s*800/.test(block), 'no weight-800');
  assert.ok(!/!important/.test(block), 'no important flag');
});
