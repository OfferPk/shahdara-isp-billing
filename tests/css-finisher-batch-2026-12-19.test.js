// CSS finisher batch 2026-12-19 (css-bug-log): 10 scoped styles.css fixes.
// Pattern-fake only; token-only colours, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const flat = styles.replace(/\s+/g, ' ');

test('target controls wrap so Clear is not clipped at 360px', () => {
  assert.match(flat, /\.target-control-item \{[^}]*flex-wrap: wrap;[^}]*min-width: 0;/);
  assert.match(flat, /\.target-input-wrapper \{[^}]*flex-wrap: wrap;[^}]*min-width: 0;/);
  assert.match(flat, /\.target-input-wrapper input \{[^}]*flex: 1 1 110px;[^}]*min-width: 0;/);
});
test('expenses sort indicator is visible in dark', () => {
  assert.match(flat, /\[data-theme="dark"\] #expensesView \.sort-indicator \{ color: var\(--color-emerald-light\); \}/);
});
test('recovery summary customer count wraps inside its card', () => {
  assert.match(flat, /\.recovery-summary-customers\{[^}]*white-space:normal;overflow-wrap:anywhere;/);
});
test('QC toggle labels reach the 44px tap floor', () => {
  assert.match(flat, /#quickCollectModal label\.qc-label:has\(> input\[type="checkbox"\]\) \{ display: flex; align-items: center; gap: var\(--space-2\); min-height: var\(--btn-min-h\); \}/);
});
test('expenses required star stays on the label row', () => {
  assert.match(flat, /#expensesView \.phase3-form label \{ display: block; \}/);
});
test('primary summary label is readable in dark', () => {
  assert.match(flat, /\[data-theme="dark"\] \.registry-create-details > summary\.primary-button \{ color: var\(--dk-bg\); \}/);
});
test('verdict banners carry success/danger tones', () => {
  assert.match(flat, /\.verdict-banner\.badge-success \{ background: var\(--ds-success-bg\);/);
  assert.match(flat, /\.verdict-banner\.badge-danger \{ background: var\(--ds-danger-bg\);/);
});
test('dues-aging phone link is styled in both themes', () => {
  assert.match(flat, /\.table-link \{ color: var\(--green\);/);
});
test('share and receipt summaries reach 44px', () => {
  assert.match(flat, /\.home-share-menu > summary\.home-share-menu-summary \{ min-height: 44px; \}/);
  assert.match(flat, /details\.recent-payment-actions-menu > summary \{ min-height: 44px; \}/);
});
