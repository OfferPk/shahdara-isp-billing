// Slot 4 dashboard chart-header reflow: the LTV and Projection
// actions rows are the only two .chart-header-actions-row
// instances. Their scoped rule set display:flex with no wrap
// while both children refuse to shrink (range group
// flex-shrink:0, action link white-space:nowrap). Chrome on the
// real markup, both themes: at 320px the LTV row needs 292px
// in a 246px card content box (Cohort Drilldown 35px past the
// card edge, 9px past the viewport) and Scenario Modeler ends
// 11px past its card; at 360px LTV still needs 292px in 286px.
// Urdu labels fit and 768px fits, so the row wraps instead of
// shrinking any tap target or label.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const html = read('index.html');

test('slot4: both actions rows can wrap instead of spilling', () => {
  assert.equal((html.match(/chart-header-actions-row/g) || []).length, 2,
    'exactly two actions rows exist (LTV + Projection)');
  const rule = '.chart-card-ltv .chart-header-actions-row,\n' +
    '.chart-card-projection .chart-header-actions-row {\n' +
    '  flex-wrap: wrap;\n}';
  assert.ok(css.includes(rule), 'scoped wrap rule at the tail');
  // No global row rule: other cards must not be restyled.
  assert.ok(!/(^|\n)\.chart-header-actions-row\s*\{/.test(css),
    'no global .chart-header-actions-row rule');
});

test('slot4: the base row contract stays intact', () => {
  const base = css.match(/\.chart-card-ltv \.chart-header-actions-row,\s*\.chart-card-projection \.chart-header-actions-row\s*\{([^}]*)\}/);
  assert.ok(base, 'base scoped rule still present');
  assert.match(base[1], /display\s*:\s*flex/);
  assert.match(base[1], /justify-content\s*:\s*space-between/);
  assert.match(base[1], /gap\s*:\s*var\(--space-2\)/);
  // Children keep their no-shrink contract; wrap absorbs it.
  assert.ok(css.includes('white-space: nowrap;'),
    'action link label stays on one line');
});

test('slot4: tail is flag/hex/weight-800 free, exceptions untouched', () => {
  const tail = css.slice(css.lastIndexOf('.chart-card-ltv .chart-header-actions-row,'));
  assert.ok(!tail.includes('!important'), 'no flagged declaration');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'no new hex');
  assert.ok(!tail.includes('800'), 'weight-800 stays locked');
  assert.ok(!tail.includes('.modal-close-btn'), '34px close untouched');
  assert.ok(!tail.includes('recent-payment'), '28px summary untouched');
});
