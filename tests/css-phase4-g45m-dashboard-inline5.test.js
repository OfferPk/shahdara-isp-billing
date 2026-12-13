// CSS Phase 4 G45m — dashboard inline-style slice 5: conditional
// state/emphasis family. Census at base: 371 inline style
// attributes across dashboard JS. Print documents (which do not
// load dashboard.css) and dynamic colours stay inline; this slice
// takes the on-screen state family — selected/active rows,
// critical/warning pills, alert/good/warn/info cells, table link
// buttons, clickable chart groups — 30 sites in ten files — and
// rides classes on flipping tokens instead. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));

test('G45m: selected and active rows ride the brand-soft token', () => {
  assert.match(css,
    /\.selected-row, \.active-row \{ background: var\(--ds-brand-soft\); font-weight: 600; \}/);
});

test('G45m: critical and warning pills ride token pairs', () => {
  assert.match(css,
    /\.dash-pill-critical \{ background: var\(--ds-danger-bg\); color: var\(--ds-danger\); \}/);
  assert.match(css,
    /\.dash-pill-warning \{ background: var\(--ds-warning-bg\); color: var\(--ds-warning\); \}/);
  for (const name of ['dashboard-aerial.js', 'dashboard-microwave.js']) {
    assert.ok(read(name).includes('status-pill-offline dash-pill-critical'), name);
    assert.ok(read(name).includes('status-pill-pending dash-pill-warning'), name);
  }
});

test('G45m: state cell colours ride flipping tokens', () => {
  assert.match(css, /\.dash-cell-alert \{ color: var\(--ds-danger-strong\); \}/);
  assert.match(css, /\.dash-cell-good \{ color: var\(--ds-success\); \}/);
  assert.match(css, /\.dash-cell-warn \{ color: var\(--ds-warning\); \}/);
  assert.match(css, /\.dash-cell-info \{ color: var\(--color-info-strong\); \}/);
  assert.match(css, /\.dash-cell-muted \{ color: var\(--muted\); \}/);
  assert.match(css, /\.dash-strong \{ font-weight: 700; \}/);
  assert.match(css, /\.dash-semibold \{ font-weight: 600; \}/);
});

test('G45m: migrated sites use the classes, inline state gone', () => {
  for (const name of ['dashboard-aerial.js', 'dashboard-microwave.js',
    'dashboard-jetting.js', 'dashboard-splice.js']) {
    assert.ok(!read(name).includes("selected-row' : ''}\" style="), name);
  }
  for (const name of ['dashboard-roadm.js', 'dashboard-synce.js']) {
    assert.ok(read(name).includes("'class=\"selected-row\"'"), name);
    assert.ok(read(name).includes('dash-cursor'), name);
  }
  for (const name of ['dashboard-jetting.js', 'dashboard-splice.js']) {
    assert.ok(!read(name).includes('table-link-btn" data-') ||
      !/table-link-btn[^>]*style=/.test(read(name)), name);
  }
  assert.match(css, /\.table-link-btn \{ border: none; background: none;/);
  assert.ok(read('dashboard-dues-aging.js').includes('dash-cell-pending'));
  assert.ok(read('dashboard-osc.js').includes('dash-cell-info'));
});

test('G45m: print inline stays, inline total bounded', () => {
  // Print documents do not load dashboard.css; their inline
  // bordered cells remain by design.
  assert.ok(read('dashboard-mom-growth.js')
    .includes('border: 1px solid'));
  let total = 0;
  for (const name of dashboardJs) {
    total += (read(name).match(/style="/g) || []).length;
  }
  assert.ok(total <= 341, `inline total ${total}`);
});
