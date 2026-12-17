// CSS Phase 4 G04 — dashboard broken group (dashboard.css only).
// Five broken-before fixes, each pinned:
//  1. batch 36-5: .text-warning raw #f59e0b (2.15 contrast on white,
//     same light amber in dark) -> var(--color-warning) token.
//  2. batch 36-3: .dashboard-charts-tabs sticky top 78px at every
//     width floated below the 58/56px phone topbar -> responsive tops.
//  3. batch 38-2: dead #dashboardView print exclusion made plain
//     Ctrl+P blank and the open Morning Briefing dialog unprintable
//     -> blanket spares main; briefing isolation rule prints the slip.
//  4. batch 38-5: seasonal chart circle hover scaled from the SVG
//     view-box centre -> transform-box: fill-box.
//  5. batch 41-7: .chart-range-group (6 uses in index.html) had no
//     rule -> shares the .chart-time-range-group track style.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = root('dashboard.css');
const page = root('index.html');
const tokens = root('tokens.css');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('G04-1: .text-warning uses the theme-aware warning token, no raw amber', () => {
  assert.match(bare, /\.text-warning\s*\{\s*color:\s*var\(--color-warning\)\s*!important;\s*\}/);
  assert.ok(!/\.text-warning\s*\{[^}]*#f59e0b/.test(bare), 'the 2.15-contrast raw amber is gone');
  // The token itself is theme-aware: dark amber on light, pale on dark.
  assert.match(tokens, /--color-warning:\s*#92400e;/);
  assert.match(tokens, /--color-warning:\s*#f6cf7a;/);
});

test('G04-2: charts tabs sticky top follows the topbar height per width', () => {
  // G14g1: the three tops ride --topbar-height, which itself
  // steps 78/58/56 at the same widths in tokens.css.
  assert.match(bare, /\.dashboard-charts-tabs\s*\{[^}]*position:\s*sticky;[^}]*top:\s*var\(--topbar-height\);/);
  assert.match(bare, /@media \(max-width: 620px\)\s*\{\s*\.dashboard-charts-tabs\s*\{\s*top:\s*var\(--topbar-height\);\s*\}\s*\}/);
  assert.match(bare, /@media \(max-width: 380px\)\s*\{\s*\.dashboard-charts-tabs\s*\{\s*top:\s*var\(--topbar-height\);\s*\}\s*\}/);
  // 380 rule after 620 rule so the narrower width wins the cascade.
  assert.ok(bare.indexOf('@media (max-width: 380px)') > bare.indexOf('@media (max-width: 620px)'));
});

test('G04-3: print blanket spares main; dead #dashboardView is gone', () => {
  assert.ok(!bare.includes('#dashboardView'), 'no rule may name the nonexistent element');
  assert.match(
    bare,
    /body:not\(\.printing-dashboard-summary\):not\(\.printing-receipt\):not\(\.printing-reminder\):not\(\.printing-batch\):not\(\.printing-statement\):not\(\.printing-invoice\):not\(\.printing-audit\)\s*>\s*\*:not\(main\):not\(dialog\[open\]\)\s*\{\s*display:\s*none\s*!important;/
  );
});

test('G04-3: briefing isolation prints only the slip while the dialog is open', () => {
  assert.match(bare, /body:has\(#dashboardBriefingModal\[open\]\) main > \*:not\(#billingDashboard\)/);
  assert.match(bare, /body:has\(#dashboardBriefingModal\[open\]\) #billingDashboard > \*:not\(#dashboardBriefingModal\)/);
  // DOM ancestry the selectors rely on (read from index.html, not assumed):
  // SK1 boot skeleton: <main> carries aria-busy until first render;
  // the ancestry intent is unchanged, only the opening tag spelling.
  const mainOpen = page.indexOf('<main id="main" aria-busy="true">');
  const billing = page.indexOf('id="billingDashboard"');
  const dialog = page.indexOf('id="dashboardBriefingModal"');
  assert.ok(mainOpen > -1 && billing > mainOpen && dialog > billing, 'dialog sits in #billingDashboard inside main');
});

test('G04-4: seasonal circle hover scales from its own centre', () => {
  const m = bare.match(/\.seasonal-chart-svg circle:hover\s*\{([^}]*)\}/);
  assert.ok(m, 'hover rule exists');
  assert.match(m[1], /transform:\s*scale\(1\.3\);/);
  assert.match(m[1], /transform-box:\s*fill-box;/);
  assert.match(m[1], /transform-origin:\s*center;/);
});

test('G04-5: .chart-range-group shares the time-range track style', () => {
  assert.match(bare, /\.chart-time-range-group,\s*\.chart-range-group\s*\{[^}]*display:\s*inline-flex;/);
  assert.match(bare, /\[data-theme="dark"\] \.chart-time-range-group,\s*\[data-theme="dark"\] \.chart-range-group\s*\{/);
  const uses = (page.match(/class="chart-range-group"/g) || []).length;
  assert.ok(uses >= 1, `chart-range-group is used in index.html (${uses} sites)`);
});

test('G04-6: chart tab bar can actually stick (region child, not header child)', () => {
  // Sticky travel is bounded by the parent box: inside the short
  // header the bar could not move at all. It now sits between the
  // header and the grid as a direct child of the region.
  const region = page.indexOf('class="dashboard-charts-region"');
  const header = page.indexOf('class="dashboard-charts-header"');
  const sub = page.indexOf('class="dashboard-charts-sub"');
  const headerClose = page.indexOf('</div>', sub);
  const tabBar = page.indexOf('id="dashboardChartsTabBar"');
  const grid = page.indexOf('class="dashboard-charts-grid"');
  assert.ok(region > -1 && header > region && sub > header, 'header inside region');
  assert.ok(tabBar > headerClose, 'tab bar after the header close, not inside it');
  assert.ok(grid > tabBar, 'tab bar before the charts grid');
  // While stuck, cards must not show through the gaps.
  const m = bare.match(/\.dashboard-charts-tabs\s*\{([^}]*)\}/);
  assert.ok(m, 'tab bar rule exists');
  assert.match(m[1], /background:\s*var\(--surface\);/);
  assert.match(m[1], /padding-block:\s*var\(--space-1\);/);
});

test('G04-7: recent payment rows reserve no wrong height', () => {
  // The row is ~56px tall but reserved 24px offscreen, jumping
  // ~96px on scroll-in; with only 3 rows the pair is dropped.
  const m = bare.match(/\.recent-payment-row\s*\{([^}]*)\}/);
  assert.ok(m, 'row rule exists');
  assert.doesNotMatch(m[1], /content-visibility/);
  assert.doesNotMatch(m[1], /contain-intrinsic-size/);
});
