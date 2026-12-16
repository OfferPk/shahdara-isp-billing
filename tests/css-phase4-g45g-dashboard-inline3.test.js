// CSS Phase 4 G45g — dashboard inline-style slice 3: non-cell
// alignment / empty-state family. Census at base: 403 inline style
// attributes across dashboard JS. Every bordered td/th sits in a
// print slip/A4 document that does not load dashboard.css, so those
// stay inline; this slice takes the on-screen empty states: six
// otdr-empty-chart divs (class had no rule), four empty table cells
// and one pure-alignment div, values identical. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));

test('G45g: empty-chart inline style is gone, class kept in six files', () => {
  const files = ['dashboard-flowspec.js', 'dashboard-pmd.js',
    'dashboard-polarization-eq.js', 'dashboard-raman.js',
    'dashboard-rpki.js', 'dashboard-sr-mpls.js'];
  for (const name of files) {
    const source = read(name);
    assert.ok(source.includes('class="otdr-empty-chart"'), name);
    assert.ok(!source.includes('otdr-empty-chart" style='), name);
  }
});

test('G45g: empty-chart rule carries the inline values', () => {
  assert.match(css, /\.otdr-empty-chart \{ padding: var\(--space-6\); text-align: center; color: var\(--text-muted\); overflow-wrap: break-word;\s+overflow-wrap: anywhere; \}/); // G13f8: anywhere upgrade, fallback kept
});

test('G45g: empty-cell classes carry alignment, padding and colour', () => {
  assert.match(css, /table td\.dash-empty-cell \{ text-align: center; padding: var\(--space-4\); color: var\(--muted\); overflow-wrap: break-word;\s+overflow-wrap: anywhere; \}/); // G13f8: anywhere upgrade, fallback kept
  assert.match(css, /table td\.dash-empty-cell-muted \{ color: var\(--text-muted\); overflow-wrap: anywhere; \}/); // G13y3: descendant empty cell wraps);
  assert.match(css, /table td\.dash-empty-cell-pad-lg \{ padding: var\(--space-6\); overflow-wrap: anywhere; \}/); // G13y3: descendant empty cell wraps);
  assert.match(css, /table td\.dash-empty-cell-pad-xl \{ padding: var\(--space-8\) var\(--space-4\); overflow-wrap: anywhere; \}/); // G13y9: descendant empty cell wraps
});

test('G45g: migrated empty cells and alignment div use the classes', () => {
  assert.ok(read('dashboard-daily-closing.js').includes('class="dash-empty-cell dash-empty-cell-muted"'));
  assert.ok(read('dashboard.js').includes('class="dash-empty-cell"'));
  assert.ok(read('dashboard-dues-aging.js').includes('class="empty-cell dash-empty-cell dash-empty-cell-pad-lg"'));
  assert.ok(read('dashboard-staff-performance.js').includes('class="dash-empty-cell dash-empty-cell-muted dash-empty-cell-pad-xl"'));
  assert.ok(!read('dashboard-pnl.js').includes('<div style="text-align: right;">'));
});

test('G45g: bordered print cells stay inline, inline total bounded', () => {
  // Print documents do not load dashboard.css; bordered cells remain.
  assert.ok(read('dashboard-mom-growth.js').includes('border: 1px solid'));
  let total = 0;
  for (const name of dashboardJs) {
    total += (read(name).match(/style="/g) || []).length;
  }
  assert.ok(total <= 392, `inline total ${total}`);
});
