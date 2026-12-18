// Slot 4 dashboard tap width: the global target floor in
// styles.css is height-only (button min-height 44px,
// flagged), so short-label segmented buttons stayed narrow
// tap targets. Measured in Chrome at 360px in both themes:
// chart-range buttons 35x44 (3M, 6M), 40x44 (12M), 41x44
// (30D); a standalone heatmap filter 43x44. Every other
// dashboard button in the census already clears 44px wide.
// The deliberate exceptions stay untouched: the unified
// 34px modal close (recorded user decision) and the compact
// 28px recent-payment actions summary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const styles = read('styles.css');

test('slot4: segmented buttons carry the 44px width floor', () => {
  const rule = '.chart-range-btn,\n.heatmap-filter-btn {\n' +
    '  min-width: var(--btn-min-h);\n}';
  assert.ok(css.includes(rule), 'grouped width floor');
  assert.equal((css.match(/min-width: var\(--btn-min-h\)/g) || []).length, 1);
});

test('slot4: the global floor really is height-only', () => {
  assert.ok(styles.includes(
    'button:not([hidden]) { min-height: 44px !important; }'),
    'height floor baseline');
  // No width floor rides along with it, which is the gap.
  assert.ok(!styles.includes(
    'button:not([hidden]) { min-width: 44px'));
});

test('slot4: deliberate exceptions untouched, no flag or hex', () => {
  // The 34px close defeater and the compact summary keep
  // their recorded sizes; this tail must not widen them.
  assert.ok(styles.includes(
    'button:not([hidden]).modal-close-btn,'));
  assert.ok(css.includes('min-height: var(--space-7);'),
    'compact summary exception');
  const tail = css.slice(css.indexOf(
    '.chart-range-btn,\n.heatmap-filter-btn'));
  assert.ok(!tail.includes('!important'), 'no flagged declaration');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'token colours only');
  assert.ok(!tail.includes('.modal-close-btn'));
});
