// CSS Phase 4 G45n — dashboard inline-style slice 6: remaining
// on-screen static and conditional inline styles. Census at base:
// 341 inline style attributes across dashboard JS, of which the
// print documents (which do not load dashboard.css) hold the bulk
// and stay inline, as do dynamic colours. This slice takes the
// on-screen remainder — metric and cell colours, stage and health
// pills, fluid diagram sizing, the worklist spacer column —
// 22 sites in thirteen files — and rides classes on flipping
// tokens instead. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));

test('G45n: emerald cell colour rides the emerald-dark token', () => {
  assert.match(css,
    /\.dash-cell-emerald \{ color: var\(--color-emerald-dark\); \}/);
  assert.ok(read('dashboard.js').includes('dash-cell-emerald'));
  assert.ok(read('dashboard-charts.js')
    .includes('chart-metric-value dash-cell-emerald'));
  assert.ok(read('dashboard-charts.js')
    .includes('chart-metric-value dash-cell-alert'));
  assert.ok(read('dashboard-iptv.js')
    .includes('chart-metric-value dash-cell-info'));
});

test('G45n: stage and health pills ride token pairs', () => {
  assert.match(css,
    /\.dash-pill-info \{ background: var\(--color-info-soft\); color: var\(--color-info-dark\); \}/);
  assert.match(css,
    /\.dash-pill-good \{ background: var\(--ds-success-bg\); color: var\(--ds-success\); \}/);
  const dash = read('dashboard.js');
  assert.ok(dash.includes("'dash-pill-critical'"));
  assert.ok(dash.includes("'dash-pill-warning'"));
  assert.ok(dash.includes("'dash-pill-info'"));
  assert.ok(read('dashboard-dwdm.js').includes("'dash-pill-good'"));
});

test('G45n: fluid diagram sizing rides svg classes', () => {
  assert.match(css, /\.dash-svg-fluid \{ width: 100%; height: auto;/);
  assert.match(css, /\.dash-svg-fluid-alt \{ width: 100%; height: auto;/);
  assert.match(css,
    /\.dash-svg-card \{ width: 100%; height: auto; background: var\(--bg-card\); border-radius: var\(--radius-xs\);/);
  assert.match(css,
    /\.dash-svg-block \{ height: auto; max-width: 100%; display: block; \}/);
  for (const name of ['dashboard-edfa-cascade.js', 'dashboard-l3vpn.js',
    'dashboard-ptp-tbc.js']) {
    assert.ok(read(name).includes('dash-svg-fluid"'), name);
  }
  for (const name of ['dashboard-kerr.js', 'dashboard-mpls-te.js']) {
    assert.ok(read(name).includes('dash-svg-card"'), name);
  }
  for (const name of ['dashboard-olp-protection.js',
    'dashboard-rocev2.js']) {
    assert.ok(read(name).includes('class="dash-svg-fluid-alt"'), name);
  }
  assert.equal((read('dashboard-mef-ethernet.js')
    .match(/dash-svg-block/g) || []).length, 2);
});

test('G45n: migrated sites use the classes, inline state gone', () => {
  assert.match(css, /\.dash-col-100 \{ width: calc\(var\(--btn-min-h-lg\) \+ var\(--btn-min-h-lg\) \+ var\(--space-1\)\); \}/); // G14g7: scale sum, still 100px
  assert.equal((read('dashboard-worklists.js')
    .match(/dash-col-100/g) || []).length, 2);
  const dash = read('dashboard.js');
  assert.ok(!dash.includes('color: #047857'));
  assert.ok(!dash.includes('color: #b91c1c'));
  assert.ok(!read('dashboard-charts.js').includes('color:#dc2626'));
  assert.ok(!read('dashboard-iptv.js').includes('color:#3b82f6'));
  assert.ok(!read('dashboard-worklists.js').includes('width: 100px'));
});

test('G45n: print and dynamic inline stays, total bounded', () => {
  // Print documents do not load dashboard.css; their inline
  // bordered cells remain by design, as do dynamic colours.
  assert.ok(read('dashboard-mom-growth.js')
    .includes('border: 1px solid'));
  assert.ok(read('dashboard.js').includes('background:${ch.color}'));
  let total = 0;
  for (const name of dashboardJs) {
    total += (read(name).match(/style="/g) || []).length;
  }
  assert.ok(total <= 319, `inline total ${total}`);
});
