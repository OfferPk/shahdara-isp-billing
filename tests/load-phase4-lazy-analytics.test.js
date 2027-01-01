// Load phase-4 lazy-analytics batch (16 fixes). The hidden #analyticsView
// is a third of index.html (963,370 B of 2,914,301 B measured 2026-12-20);
// the build extracts it to dist/views/analytics.html (precached by the SW,
// fetched on first open) so first paint parses only the dashboard shell.
// Source index.html keeps the full view (dev/tests/census unchanged).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLazyViews, LAZY_VIEWS, isLazyViewFile, minifyHtml } from '../build.mjs';
import { validateLazyFragment, lazyViewNameForScreen } from '../screen-router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(ROOT, f), 'utf8');
const idsOf = html => [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);

test('fix1+2: marker in source, parser-depth extractor cuts the exact span', async () => {
  const index = await read('index.html');
  assert.ok(index.includes('<section id="analyticsView" class="phase3-view" aria-labelledby="analyticsHeading" hidden data-lazy-view="analytics">'),
    'analyticsView carries the data-lazy-view marker, source view intact');
  assert.deepEqual(LAZY_VIEWS, ['analytics']);
  const { html, fragments } = extractLazyViews(index);
  const frag = fragments.analytics;
  assert.ok(frag, 'fragment extracted');
  // Nested <section>s inside must not end the span early (regex would).
  assert.ok(frag.includes('id="diagnosticsLabCollapsible"'), 'lab details inside fragment');
  assert.ok(frag.trimEnd().endsWith('</section>'), 'fragment ends at the matching close tag');
  assert.ok(!html.includes('id="diagnosticsLabCollapsible"'), 'shell no longer carries the lab');
  assert.ok(Buffer.byteLength(frag) > 800_000, `fragment is the big hidden view (${Buffer.byteLength(frag)} B)`);
  assert.ok(Buffer.byteLength(html) < Buffer.byteLength(index) - 800_000, 'shell shrinks by the fragment');
});

test('fix4+15: placeholder replace-not-nest, id multiset preserved, dashboard order + logo2 x7', async () => {
  const index = await read('index.html');
  const { html, fragments } = extractLazyViews(index);
  assert.equal(idsOf(html).filter(id => id === 'analyticsView').length, 1, 'placeholder id exactly once in shell');
  assert.equal(idsOf(fragments.analytics).filter(id => id === 'analyticsView').length, 1, 'fragment root id once');
  const shellIds = idsOf(html).filter(id => id !== 'analyticsView');
  const fragIds = idsOf(fragments.analytics).filter(id => id !== 'analyticsView');
  const sourceIds = idsOf(index).filter(id => id !== 'analyticsView');
  assert.deepEqual([...shellIds, ...fragIds].sort(), [...sourceIds].sort(),
    'shell + fragment id multiset equals source (no duplicate, none lost)');
  const order = ['LIVE SUMMARY', 'Add payment', 'Total Dues', 'Cash in Hand', 'Active Subscribers']
    .map(label => html.indexOf(label));
  assert.ok(order.every((pos, i) => pos > 0 && (i === 0 || pos > order[i - 1])),
    `dashboard-first order kept in shell: ${order.join('<')}`);
  assert.equal((html.match(/icon-192\.png\?v=logo2/g) || []).length, 7, 'new logo x7, old S mark not back');
  // Phase-5 root fix: placeholder must NOT start aria-busy — the update
  // busy check read it as a mid-entry state and blocked Refresh forever.
  const ph = html.match(/<section[^>]*id="analyticsView"[^>]*><\/section>/);
  assert.ok(ph && !ph[0].includes('aria-busy'), 'placeholder is hidden+empty, not busy');
});

test('fix3+14+16: fragment minified, lazy file excluded from first-load budget, census re-pinned', async () => {
  const index = await read('index.html');
  const { fragments } = extractLazyViews(index);
  assert.equal(fragments.analytics, minifyHtml(fragments.analytics), 'fragment already minified');
  assert.ok(isLazyViewFile('views/analytics.html'), 'fragment is a lazy-view file');
  assert.ok(!isLazyViewFile('index.html') && !isLazyViewFile('app.js'), 'shell files are not lazy');
  // Census re-pin from fresh measure (2026-12-20 main 86061e9e): source
  // index lines/ids unchanged by the marker; fragment ids pinned exactly.
  assert.equal(index.split('\n').length - 1, 32861 /* insights +5 index lines, baqaya-top +1 index line */ /* Batch27 blue card comment +6 index lines */ /* Batch21 +4 index lines */ /* Business Khooji +4 index lines 2026-12-29 */ /* kpi-colourful +2 bar lines 2026-12-28 */ /* batch15 +1 preview line */ /* qc-automonth +16 lines 2026-12-28 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'source index line census');
  assert.equal(idsOf(fragments.analytics).length, 5592, 'fragment id census');
  assert.equal(new Set(idsOf(fragments.analytics)).size, 5500, 'fragment unique id census');
});

test('fix5+6: SW treats .html as asset (no shell fallback), loader fetches no-query', async () => {
  const sw = await read('sw.js');
  assert.ok(/isAssetRequest[\s\S]*?html/.test(sw), 'html in asset regex: fragment miss can never return the shell');
  const router = await read('screen-router.js');
  assert.ok(router.includes("fetch(`./views/${name}.html`"), 'no-query fragment fetch hits the precache entry');
  assert.ok(!/views\/\$\{name\}\.html\?/.test(router), 'no version query on fragment fetch');
});

test('fix7: fragment validation rejects shell/wrong fragments before inject', () => {
  assert.equal(validateLazyFragment('<section id="analyticsView" data-lazy-view="analytics">x</section>', 'analytics'), true);
  assert.equal(validateLazyFragment('<section id="billingDashboard">shell</section>', 'analytics'), false);
  assert.equal(validateLazyFragment('<section id="analyticsView">no marker</section>', 'analytics'), false);
  assert.equal(validateLazyFragment('', 'analytics'), false);
  assert.equal(validateLazyFragment(null, 'analytics'), false);
});

test('fix8+9: analytics + diagnostics-lab routes map to the lazy view, others do not', () => {
  assert.equal(lazyViewNameForScreen('analytics'), 'analytics');
  assert.equal(lazyViewNameForScreen('diagnostics-lab'), 'analytics');
  assert.equal(lazyViewNameForScreen('home'), null);
  assert.equal(lazyViewNameForScreen('customers'), null);
});

test('fix10+11+12+13: bind-once hook, language observer, bilingual loading + retry fail-open', async () => {
  const app = await read('app.js');
  assert.ok(app.includes('window.__bindAnalyticsView'), 'app exposes bind hook');
  assert.ok(app.includes('analyticsControlsBound'), 'bind-once guard');
  assert.ok(!app.includes("$('#areaIntelMonth').addEventListener"),
    'no non-optional top-level bind on a lazy element (would crash dist boot)');
  const router = await read('screen-router.js');
  assert.ok(router.includes('لوڈ ہو رہا ہے'), 'Urdu loading label');
  assert.ok(router.includes('data-lazy-retry'), 'retry button on fetch failure');
  assert.ok(router.includes('__ensureLazyView'), 'router exposes ensure for app guard');
  assert.ok(app.includes('!lazyHost.hidden'), 'background renderPhase3 at boot must not hydrate eagerly');
  const navLang = await read('nav-language.js');
  assert.ok(navLang.includes('MutationObserver'), 'language pass re-applies to hydrated nodes');
});
