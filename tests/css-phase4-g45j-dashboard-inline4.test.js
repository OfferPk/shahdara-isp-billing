// G49b re-pin: dashboard spacing in space-token form (value-identical).
// CSS Phase 4 G45j — dashboard inline-style slice 4: on-screen
// meta/badge text family. Census at base: 392 inline style
// attributes across dashboard JS. Print documents (which do not
// load dashboard.css) and dynamic colours stay inline; this slice
// takes every on-screen sub-floor inline font size outside the
// print generators — 21 sites in nine files — and rides classes
// at the label floor step instead. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));

test('G45j: meta class sits at the label floor step', () => {
  assert.match(css, /\.dash-meta \{ font-size: var\(--text-xs\); overflow-wrap: break-word;\s+overflow-wrap: anywhere; \}/); // G13i5: anywhere upgrade, break-word fallback kept
  assert.match(css, /\.dash-meta-block \{ display: block; \}/);
  assert.match(css, /\.dash-meta-note \{ margin: var\(--space-1\) 0; overflow-wrap: break-word;\s+overflow-wrap: anywhere; \}/); // G13i5: anywhere upgrade, break-word fallback kept
  assert.match(css, /\.dash-meta-muted \{ color: var\(--muted\); \}/);
});

test('G45j: small badge and button classes carry the inline padding', () => {
  assert.match(css, /\.sim-delta-badge\.dash-badge-sm \{ padding: var\(--space-0-5\) var\(--space-1-5\); \}/); // G13dg: half-step tokens, same padding
  assert.match(css, /\.dash-btn-sm \{ padding: var\(--space-0-5\) var\(--space-2\); font-size: var\(--text-xs\); \}/); // G13dg
  assert.match(css, /\.dash-fault-badge \{ display: inline-block; padding: var\(--space-0-25\) var\(--space-1\); border-radius: var\(--radius-3\); \}/); // G13l5: exact value named, site rides it
});

test('G45j: migrated meta sites use the classes, inline size gone', () => {
  const dash = read('dashboard.js');
  assert.equal((dash.match(/class="text-muted dash-meta"/g) || []).length, 6);
  assert.ok(dash.includes('class="text-muted dash-meta dash-meta-note"'));
  assert.ok(read('dashboard-dues-aging.js')
    .includes('class="text-muted dash-meta dash-meta-block"'));
  for (const name of ['dashboard-pon-dba.js', 'dashboard-splice.js',
    'dashboard-splicer.js']) {
    assert.ok(read(name).includes('class="dash-meta dash-meta-muted"'), name);
  }
});

test('G45j: migrated badge and button sites use the classes', () => {
  for (const name of ['dashboard.js', 'dashboard-solar.js']) {
    assert.ok(read(name).includes('sim-delta-badge dash-meta ${'), name);
  }
  for (const name of ['dashboard-jetting.js', 'dashboard-splice.js']) {
    assert.ok(read(name)
      .includes('sim-delta-badge dash-meta dash-badge-sm ${'), name);
  }
  assert.ok(read('dashboard-roadm.js')
    .includes('secondary-button dash-btn-sm roadm-select-row-btn'));
  assert.ok(read('dashboard-synce.js')
    .includes('secondary-button dash-btn-sm synce-select-row-btn'));
  assert.ok(read('dashboard-otdr.js')
    .includes('dash-meta dash-fault-badge'));
});

test('G45j: print inline stays, inline total bounded', () => {
  // Print documents do not load dashboard.css; their inline
  // sub-floor sizes remain by design.
  assert.ok(read('dashboard-mom-growth.js').includes('font-size: 11px'));
  let total = 0;
  for (const name of dashboardJs) {
    total += (read(name).match(/style="/g) || []).length;
  }
  assert.ok(total <= 371, `inline total ${total}`);
});
