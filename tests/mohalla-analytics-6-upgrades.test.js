// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// tests/mohalla-analytics-6-upgrades.test.js — Area / Mohalla Analytics
// 6 upgrades (2026-12-05): Billed → Total Bill + metric strip; single
// card + 4px accent; (i) inline + Sort pill; performance bands; pills;
// tap feel. Fixtures reuse the reports-tab-overhaul family
// (pattern-fake areas, small bills) — no figure from the user's
// screenshots appears here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (n) => readFileSync(join(root, n), 'utf8');

const appJs = read('app.js');
const css = read('components.css');
const indexHtml = read('index.html');
const tokensCss = read('tokens.css');
const langJs = read('nav-language.js');

// --- pure helpers, extracted from app.js and evaluated (both are
// self-contained: no external references, so the eval is exact) ---
function extractFn(name, params) {
  const src = appJs.match(new RegExp(`function ${name}\\(${params}\\) \\{[\\s\\S]*?\\n\\}`))?.[0];
  assert.ok(src, `${name} missing from app.js`);
  return eval(`(${src})`);
}
const mohallaCollectionBand = extractFn('mohallaCollectionBand', 'rate');
const sortMohallaAreasForDisplay = extractFn('sortMohallaAreasForDisplay', 'areas, sortBy');

test('band helper: boundaries belong to the higher band; null reads as 0 → low', () => {
  assert.equal(mohallaCollectionBand(39.9), 'low');
  assert.equal(mohallaCollectionBand(40), 'mid');
  assert.equal(mohallaCollectionBand(74.9), 'mid');
  assert.equal(mohallaCollectionBand(75), 'high');
  assert.equal(mohallaCollectionBand(100), 'high');
  assert.equal(mohallaCollectionBand(0), 'low');
  assert.equal(mohallaCollectionBand(null), 'low');
  assert.equal(mohallaCollectionBand(undefined), 'low');
});

test('sort: pending keeps builder order; collected is rate DESC, null last, ties by outstanding', () => {
  const areas = [
    { key: 'a', label: 'A', collectionRate: 20, outstanding: 9000 },
    { key: 'b', label: 'B', collectionRate: 80, outstanding: 1000 },
    { key: 'c', label: 'C', collectionRate: null, outstanding: 5000 },
    { key: 'd', label: 'D', collectionRate: 80, outstanding: 3000 },
  ];
  assert.deepEqual(sortMohallaAreasForDisplay(areas, 'pending').map((r) => r.key), ['a', 'b', 'c', 'd']);
  assert.deepEqual(sortMohallaAreasForDisplay(areas, 'collected').map((r) => r.key), ['d', 'b', 'a', 'c']);
  // the input array is not mutated — the render sorts a copy
  assert.deepEqual(areas.map((r) => r.key), ['a', 'b', 'c', 'd']);
});

// --- card template, rendered with stubs (same pattern as the
// Collect-tab compact test: slice the template literal, eval it) ---
function renderCard(area) {
  const line = appJs.split('\n').find((l) => l.includes('return `<article class="mohalla-card">'));
  assert.ok(line, 'card template line missing from app.js');
  const tpl = line.slice(line.indexOf('return `') + 'return '.length, line.lastIndexOf('`;') + 1);
  const t = (key, _ctx, params) => {
    const dict = {
      mohalla_card_aria: `Show pending and partial customers in ${params?.area ?? ''}`,
      mohalla_card_count: `${params?.count ?? ''} customers`,
      bill_service_active: 'Active',
      bill_service_offline: 'Offline',
      mohalla_card_billed: 'Total Bill',
      mohalla_card_collected: 'Collected',
      mohalla_card_pending: 'Pending',
      mohalla_card_rate: `${params?.rate ?? ''}% collected`,
      mohalla_card_rate_over: 'Over 100% — collected more than billed',
      mohalla_card_popular: `Popular: ${params?.package ?? ''}`,
    };
    return dict[key] ?? key;
  };
  const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const formatAmount = (n) => `PKR ${Number(n).toLocaleString('en-PK')}`;
  const rate = area.collectionRate ?? 0;
  const rateOver100 = (area.collectionRate ?? 0) > 100;
  const rateText = rateOver100 ? t('mohalla_card_rate_over') : t('mohalla_card_rate', null, { rate });
  const popular = area.popularPackage ? t('mohalla_card_popular', null, { package: area.popularPackage }) : '';
  const band = mohallaCollectionBand(area.collectionRate);
  return eval(tpl);
}

const lowArea = { key: 'charyaa', label: 'Charyaa', customers: 3, activeCustomers: 2, offlineCustomers: 1, billed: 3000, collected: 600, outstanding: 2400, collectionRate: 20, popularPackage: '15 Mbps Unlimited' };
const midArea = { key: 'kishtii', label: 'Kishtii', customers: 2, activeCustomers: 1, offlineCustomers: 0, billed: 3000, collected: 1500, outstanding: 1500, collectionRate: 50, popularPackage: '10 Mbps' };
const highArea = { key: 'chamyaa', label: 'Chamyaa', customers: 1, activeCustomers: 1, offlineCustomers: 0, billed: 1000, collected: 900, outstanding: 100, collectionRate: 90, popularPackage: null };
const overArea = { key: 'unassigned', label: 'Unassigned / Not set', customers: 1, activeCustomers: 1, offlineCustomers: 0, billed: 1000, collected: 1200, outstanding: 0, collectionRate: 120, popularPackage: '5 Mbps' };

test('render: band modifier class matches the rate; over-100% shows the note, not a number', () => {
  assert.ok(renderCard(lowArea).includes('mohalla-band-low'), 'low card carries the low band');
  assert.ok(renderCard(midArea).includes('mohalla-band-mid'), 'mid card carries the mid band');
  assert.ok(renderCard(highArea).includes('mohalla-band-high'), 'high card carries the high band');
  assert.ok(renderCard(overArea).includes('mohalla-band-high'), 'over-100% is still the high band');
  assert.ok(renderCard(overArea).includes('Over 100% — collected more than billed'), 'over-100% note shown');
  assert.ok(!renderCard(overArea).includes('120% collected'), 'over-100% number hidden');
  assert.ok(renderCard(midArea).includes('50% collected'), 'rate text kept');
});

test('render: count pill + chevron; offline dot red iff offline > 0; popular pill', () => {
  const low = renderCard(lowArea);
  const mid = renderCard(midArea);
  assert.ok(low.includes('class="mohalla-card-customers">3 customers</span>'), 'count is the slate pill');
  assert.ok(low.includes('class="mohalla-card-chevron" aria-hidden="true">›</span>'), 'chevron beside the count');
  assert.ok(low.includes('mohalla-status-offline--some'), 'offline 1 → red offline');
  assert.ok(low.includes('Offline 1'), 'offline count kept');
  assert.ok(!mid.includes('mohalla-status-offline--some'), 'offline 0 → no red offline');
  assert.ok(mid.includes('mohalla-status-dot'), 'status dots present');
  assert.ok(low.includes('class="mohalla-card-package">Popular: 15 Mbps Unlimited</span>'), 'popular is the pill');
  assert.ok(!renderCard(highArea).includes('mohalla-card-package'), 'no popular package → no pill');
});

test('render: Total Bill label on the first metric; single article wrapper kept', () => {
  const html = renderCard(lowArea);
  assert.ok(html.includes('Total Bill'), 'Billed is now Total Bill');
  assert.ok(!html.includes('>Billed<'), 'no bare Billed label left');
  assert.ok(html.startsWith('<article class="mohalla-card">'), 'article wrapper kept (frame stripped by CSS)');
  assert.ok(html.includes('class="mohalla-card-metrics"'), 'metrics row kept for the strip');
  assert.ok(html.includes('class="mohalla-rate-text">20% collected</span>'), 'rate text has its class');
});

test('CSS: scoped article reset + single-card button + strip + bands + pills + tap feel', () => {
  assert.ok(css.includes('.mohalla-analytics-grid > .mohalla-card { background: none; border: none; border-radius: 0; padding: 0; min-height: 0; }'), 'scoped reset kills the outer frame');
  assert.ok(css.includes('.mohalla-card { display: flex;'), 'shared .mohalla-card rule stays (dashboard cards intact)');
  assert.ok(/\.mohalla-card-btn \{[^}]*border-radius: var\(--radius-16\)/.test(css), 'button is the 16px card'); // G14c9: exact 16px token ride
  assert.ok(/\.mohalla-card-btn \{[^}]*box-shadow: var\(--mohalla-card-shadow\)/.test(css), 'button shadow token');
  assert.ok(/\.mohalla-card-btn::before \{[^}]*width: 4px/.test(css), '4px accent bar');
  assert.ok(/\.mohalla-analytics-grid \.mohalla-card-btn:active \{[^}]*transform: scale\(0\.98\)/.test(css), 'press scale (scoped — the generic button:active 0.95 would otherwise win)');
  assert.ok(/\.mohalla-analytics \.mohalla-sort-pill:active \{[^}]*transform: scale\(0\.97\)/.test(css), 'pill press scale (same specificity trap)');
  assert.ok(/\.mohalla-card-btn:focus-visible \{[^}]*outline: var\(--border-width-3\) solid var\(--green\)/.test(css), 'focus outline');
  assert.ok(/\.mohalla-card-metrics \{[^}]*background: var\(--ds-nested\)/.test(css), 'strip background');
  assert.ok(/\.mohalla-card-metrics strong \{[^}]*font-variant-numeric: var\(--numeric\)/.test(css), 'tabular nums on metric values');
  assert.ok(css.includes('.mohalla-card-metrics > span:last-child { text-align: end; }'), 'pending column right-aligned');
  assert.ok(/\.mohalla-rate-bar > span \{[^}]*background: var\(--mohalla-band\)/.test(css), 'bar fill uses the band');
  assert.ok(/\.mohalla-rate-text \{[^}]*color: var\(--mohalla-band\)/.test(css), 'bold % uses the band');
  assert.ok(/\.mohalla-card-customers \{[^}]*background: var\(--color-slate-100\)/.test(css), 'customers slate pill');
  assert.ok(/\.mohalla-card-package \{[^}]*border: var\(--border-width\) solid var\(--qc-purple-border\)/.test(css), 'popular purple pill border'); // G13z5: width rides exact token
  assert.ok(/\.mohalla-status-offline--some \{[^}]*color: var\(--mohalla-band-low\)/.test(css), 'offline-some red text');
  assert.ok(css.includes('.mohalla-analytics .table-heading { display: flex;'), 'heading flex override for the phone');
  assert.ok(css.includes('.mohalla-analytics .table-heading { display: flex; align-items: center; position: relative; }'), 'heading is the tooltip anchor');
  assert.ok(css.includes('.mohalla-analytics .help-tip { position: static; }'), 'tooltip anchors to the heading, not the moved (i) — otherwise ~100px clips off the left edge');
  assert.ok(css.includes('.mohalla-analytics-title-row { display: flex; align-items: center; gap: var(--space-2); overflow-wrap: anywhere; }') /* G13ca: title row also wraps long words (clip tail 23) */, 'title row flex, gap 8px');
});

test('heading: (i) sits inside the title row next to the h3; Sort pill follows it', () => {
  const line = indexHtml.split('\n').find((l) => l.includes('id="mohallaAnalyticsHeading"'));
  assert.ok(line, 'analytics heading line missing');
  const titleRow = line.indexOf('mohalla-analytics-title-row');
  const h3 = line.indexOf('mohallaAnalyticsHeading');
  const details = line.indexOf('reports-status-help');
  const pill = line.indexOf('id="mohallaSortPill"');
  assert.ok(titleRow > -1 && titleRow < h3, 'title row wraps the h3');
  assert.ok(details > h3, '(i) details comes after the h3, inside the title row');
  assert.ok(pill > details, 'Sort pill comes after the (i) details');
  assert.ok(line.includes('class="mohalla-sort-pill"'), 'pill class present');
  assert.ok(line.includes('data-i18n="mohalla_sort_pending"'), 'pill starts on the pending label');
  assert.ok(line.includes('mohalla_analytics_sub'), 'help text key stays on the (i)');
});

test('wiring: pill toggles the sort state and re-renders; render sorts a copy, builder untouched', () => {
  assert.ok(appJs.includes("let mohallaSortBy = 'pending'"), 'in-memory sort state, default pending');
  assert.ok(appJs.includes("$('#mohallaSortPill')?.addEventListener('click'"), 'pill click wired');
  assert.ok(appJs.includes("mohallaSortBy = mohallaSortBy === 'collected' ? 'pending' : 'collected';"), 'toggle flips the state');
  assert.ok(appJs.includes('sortMohallaAreasForDisplay(result.areas, mohallaSortBy)'), 'render sorts a copy at display time');
  assert.ok(appJs.includes('syncMohallaSortPill();'), 'pill label syncs on render');
  const insights = read('owner-insights.js');
  assert.ok(insights.includes('b.outstanding - a.outstanding || b.billed - a.billed || a.label.localeCompare(b.label)'), 'builder order untouched');
});

test('i18n: Total Bill revalue + two sort keys in both dicts', () => {
  assert.ok(langJs.includes("mohalla_card_billed: 'Total Bill'"), 'EN Total Bill');
  assert.ok(langJs.includes("mohalla_card_billed: 'کل بل'"), 'UR Total Bill');
  assert.ok(langJs.includes("mohalla_sort_pending: 'Pending ↓'"), 'EN sort pending');
  assert.ok(langJs.includes("mohalla_sort_collected: 'Collected %'"), 'EN sort collected');
  assert.ok(langJs.includes("mohalla_sort_pending: 'بقایا ↓'"), 'UR sort pending');
  assert.ok(langJs.includes("mohalla_sort_collected: 'وصولی %'"), 'UR sort collected');
});

test('tokens: band tokens + purple border + shadow exist in both themes', () => {
  for (const name of ['--mohalla-band-low', '--mohalla-band-mid', '--mohalla-band-high', '--qc-purple-border', '--mohalla-card-shadow']) {
    assert.ok(tokensCss.includes(name), `${name} missing from tokens.css`);
  }
  assert.ok(tokensCss.includes('--mohalla-band-low: #ef4444;'), 'low light value');
  assert.ok(tokensCss.includes('--mohalla-band-mid: #f59e0b;'), 'mid light value');
  // G13z1 re-pin: root value aliases --color-emerald at
  // the identical light value; dark value below unchanged.
  assert.ok(tokensCss.includes('--mohalla-band-high: var(--color-emerald);'), 'high light value');
  assert.ok(tokensCss.includes('--qc-purple-border: #ede9fe;'), 'purple border light value');
  // G13y7 re-pin: dark band values alias the canonical dark
  // tokens they always duplicated, in both dark blocks.
  assert.ok(tokensCss.includes('--mohalla-band-low: var(--ds-danger-strong);'), 'low dark value');
  assert.ok(tokensCss.includes('--mohalla-band-mid: var(--color-pending);'), 'mid dark value');
  assert.ok(tokensCss.includes('--mohalla-band-high: var(--dk-accent);'), 'high dark value');
});
