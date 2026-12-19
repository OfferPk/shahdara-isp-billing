import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteIndexHtml } from '../build.mjs';
import { dashboardWidgetSectionIdsInPreferredOrder, DASHBOARD_WIDGET_SECTIONS } from '../dashboard-widget-order.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFile(path.join(ROOT, f), 'utf8');

// Owner phone 2026-12-19: load still 13-15s, first page must be the
// Billing dashboard (search, Live Summary, Add payment, KPI cards),
// tiles/Morning Briefing below, and the top still showed the old S
// mark instead of the new logo.
test('phase 3: KPI cards always first, share menu below briefing', () => {
  const ids = DASHBOARD_WIDGET_SECTIONS.map((s) => s.id);
  assert.equal(ids[0], 'homeKpiStrip');
  assert.ok(ids.indexOf('homeShareMenu') > ids.indexOf('morningBriefingSection'));
  const saved = dashboardWidgetSectionIdsInPreferredOrder({
    operator: 'owner', status: 'active', dateSet: '2026-12-19',
    widgets: ['Morning Briefing', 'Primary billing actions', 'Key performance indicators'],
  });
  assert.equal(saved[0], 'homeKpiStrip', 'saved order cannot put briefing/tiles above KPI cards');
});

test('phase 3: secondary entries load on idle in dist, app stays immediate', () => {
  const index = '<link rel="stylesheet" href="./styles.css?v=1.11.0">'
    + '<script type="module" src="./app.js?v=1.11.0"></script>'
    + '<script type="module" src="./bulk-collect.js?v=1.11.0"></script>'
    + '<script type="module" src="./payments-inbox.js?v=1.11.0"></script></body>';
  const out = rewriteIndexHtml(index, '?v=1.11.0');
  assert.ok(out.includes('src="./app.js?v=1.11.0"'), 'app entry stays a script tag');
  assert.ok(!out.includes('src="./bulk-collect.js'), 'bulk collect no longer a boot script');
  assert.ok(out.includes("import('./bulk-collect.js?v=1.11.0')"));
  assert.ok(out.includes('requestIdleCallback'));
  assert.ok(out.includes("addEventListener('pointerdown'"), 'first tap flushes deferred entries');
});

test('phase 3: new logo cache-busted, icon cache match is exact', async () => {
  const index = await read('index.html');
  assert.ok(!index.includes('./icon-192.png"'), 'no unversioned icon reference left');
  assert.ok(index.includes('./icon-192.png?v=logo2'));
  const manifest = await read('manifest.webmanifest');
  assert.ok(manifest.includes('./icon-192.png?v=logo2'));
  const sw = await read('sw.js');
  assert.ok(sw.includes('ignoreSearch: /\\.(?:js|css)$/i.test'),
    'only js/css ignore the query; a versioned icon misses the old cache and fetches the new logo');
});

test('phase 3: phone dashboard top is compact, KPI in first screen', async () => {
  const css = await read('dashboard.css');
  assert.ok(css.includes('#billingDashboard > .dashboard-units { display: none; }'));
  assert.ok(css.includes('#billingDashboard > .home-kpi-strip { order: -1; }'),
    'KPI cards directly after the heading, banners/tiles/briefing below');
});
