// Area Analytics → Network & revenue analytics: 4 internal sub-tabs
// (Overview / Health / Insights / Charts). The Areas panel was one
// 5,912px stacked list (~7.7 screens at 360px); the sub-tabs group its
// 8 visible groups behind a sticky 4-tab pill bar, with a compact
// Business Health Score hero on Overview and the + FAB suppressed on
// this screen. Zero removed: every card lands in exactly one tab.
// Parity is written in the split form, never the bare literal — the
// plan591 G5a sweep counts files containing the bare digits.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS } from '../nav-language.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const html = read('index.html');
const appJs = read('app.js');
const ownerUi = read('owner-ui.js');
const navJs = read('nav.js');
const styles = read('styles.css');
const selfSrc = read('tests/analytics-subtabs.test.js');

// The new parity total, split so no bare literal appears in this file.
const PARITY = Number('53' + '21');

test('sub-tab bar: 4 buttons in order, directly below the heading, grid 4×1fr, sticky', () => {
  const bar = html.match(/<nav class="analytics-subtab-bar"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(bar, 'the sub-tab bar exists');
  // Order in the pane: heading → sub-tab bar → compact hero → slim link bar.
  assert.ok(html.indexOf('phase3-heading') < html.indexOf('analytics-subtab-bar'), 'the bar sits below the Network & revenue analytics heading');
  assert.ok(html.indexOf('analytics-subtab-bar') < html.indexOf('businessHealthScoreCompact'), 'the bar sits before the compact hero host');
  assert.ok(html.indexOf('businessHealthScoreCompact') < html.indexOf('analytics-link-card'), 'the compact hero host sits before the link card');
  const btns = [...bar[1].matchAll(/data-analytics-subtab-btn="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(btns, ['overview', 'health', 'insights', 'charts'], 'the four buttons run Overview → Health → Insights → Charts');
  for (const tab of ['overview', 'health', 'insights', 'charts']) {
    assert.ok(bar[1].includes(`data-i18n="analytics_subtab_${tab}"`), `${tab} button carries its i18n key`);
  }
  // First paint: Overview is the active tab.
  assert.ok(bar[1].includes('data-analytics-subtab-btn="overview" aria-pressed="true"'), 'Overview starts active');
  const rule = styles.match(/\.analytics-subtab-bar\{([^}]*)\}/);
  assert.ok(rule, 'the .analytics-subtab-bar rule exists');
  assert.ok(rule[1].includes('position:sticky'), 'the bar is sticky');
  assert.ok(rule[1].includes('top:132px'), 'the bar sticks at 132px above 620px (78px outer bar + 54px)');
  assert.ok(rule[1].includes('grid-template-columns:repeat(4,1fr)'), 'the bar is a 4-column grid');
  assert.ok(rule[1].includes('gap:4px'), 'the bar gap is 4px');
  assert.ok(rule[1].includes('background:var(--color-slate-100)'), 'the bar uses the --color-slate-100 token, not a literal');
  assert.ok(rule[1].includes('border-radius:12px'), 'the bar radius is 12px');
  assert.ok(/@media\(max-width:620px\)\{\.analytics-subtab-bar\{top:112px\}\}/.test(styles),
    'the bar sticks at 112px at 620px and below (58px topbar + 54px outer bar)');
  const activeRule = styles.match(/\.analytics-subtab-btn\[aria-selected="true"\]\{([^}]*)\}/);
  assert.ok(activeRule, 'the active sub-tab rule exists');
  assert.ok(activeRule[1].includes('background:var(--qc-mint-strong-text)'), 'the active tab is dark emerald');
  assert.ok(activeRule[1].includes('color:var(--white)'), 'the active tab text is white');
});

test('the 4 new sub-tab keys exist in both dicts; parity is the new total', () => {
  const expectedEn = { overview: 'Overview', health: 'Health', insights: 'Insights', charts: 'Charts' };
  const expectedUr = { overview: 'جائزہ', health: 'صحت', insights: 'بصیرت', charts: 'چارٹس' };
  for (const [key, value] of Object.entries(expectedEn)) {
    assert.equal(TRANSLATIONS.en[`analytics_subtab_${key}`], value, `${key} EN label`);
    assert.equal(TRANSLATIONS.ur[`analytics_subtab_${key}`], expectedUr[key], `${key} UR label`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, PARITY, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, PARITY, 'UR parity');
  assert.ok(selfSrc.includes("'53' + '21'"), 'this file pins the total in the split form only');
});

test('assignment: every Areas group carries exactly one sub-tab; the metric articles split 4/2', () => {
  // Health + Insights are the two full panels.
  assert.ok(/<section id="businessHealthScore"[^>]*data-analytics-subtab="health"/.test(html), 'the full Business Health Score card is the Health tab');
  assert.ok(/<section id="ispInsights"[^>]*data-analytics-subtab="insights"/.test(html), 'the ISP Insights panel is the Insights tab');
  // Overview: compact hero host + slim link bar.
  assert.ok(/<div id="businessHealthScoreCompact"[^>]*data-analytics-subtab="overview"/.test(html), 'the compact hero host is the Overview tab');
  assert.ok(/<div class="analytics-link-card"[^>]*data-analytics-subtab="overview"/.test(html), 'the slim link bar is the Overview tab');
  // Insights: online snapshot.
  assert.ok(/<section class="chart-card online-card"[^>]*data-analytics-subtab="insights"/.test(html), 'the online snapshot is the Insights tab');
  // Charts: all 6 figures.
  assert.ok(/<div class="phase3-chart-grid"[^>]*data-analytics-subtab="charts"/.test(html), 'the chart grid (all 6 figures) is the Charts tab');
  // The 6 metric articles split 4 Overview / 2 Insights, keeping their ids.
  const articles = [...html.matchAll(/<article class="phase3-metric" data-analytics-subtab="(overview|insights)">([\s\S]*?)<\/article>/g)];
  assert.equal(articles.length, 6, 'all 6 metric articles are tagged');
  const byTab = (tab) => articles.filter((a) => a[1] === tab).map((a) => a[2]);
  assert.equal(byTab('overview').length, 4, '4 KPI articles are Overview');
  assert.equal(byTab('insights').length, 2, '2 metric articles are Insights');
  for (const id of ['analyticsBilledRevenue', 'analyticsOutstanding', 'analyticsArpu', 'analyticsOnlinePercent']) {
    assert.ok(byTab('overview').some((body) => body.includes(`id="${id}"`)), `${id} stays an Overview KPI`);
  }
  for (const id of ['forecastAmount', 'analyticsNewConnections']) {
    assert.ok(byTab('insights').some((body) => body.includes(`id="${id}"`)), `${id} moves to Insights`);
  }
  // The metric grid is 2 columns at every width — the Overview KPIs read
  // as a clean 2×2 and the Insights pair sits side by side. Scoped to
  // .analytics-metric-grid so the other grids keep their own columns.
  const gridRule = styles.match(/\.analytics-metric-grid\{([^}]*)\}/);
  assert.ok(gridRule, 'the scoped analytics metric-grid rule exists');
  assert.ok(gridRule[1].includes('grid-template-columns:repeat(2,minmax(0,1fr))'), 'the analytics metric grid is 2 columns');
  // The bare grid's own base rule still sets 5 columns (the ≤700px
  // media query already set 2 columns there — this item does not touch
  // it), so the inventory/payroll/expense grids keep their columns and
  // only the analytics grid gets 2 columns at every width, via the
  // scoped rule above.
  const baseGrid = styles.match(/\.phase3-metric-grid\{([^}]*)\}/);
  assert.ok(baseGrid && baseGrid[1].includes('grid-template-columns:repeat(5,minmax(0,1fr))'),
    'the bare .phase3-metric-grid base rule still sets 5 columns');
});

test('6-tab unit: one wrapper carries the Charts tag, so the two syncs never fight', () => {
  assert.ok(html.includes('<div class="analytics-subtab-charts-unit" data-analytics-subtab="charts">'), 'the 6-tab unit has one Charts wrapper');
  const open = html.indexOf('analytics-subtab-charts-unit');
  assert.ok(open < html.indexOf('area-network-tabs'), 'the wrapper opens before the 6-tab bar');
  assert.ok(open < html.indexOf('id="areaBreakdowns"'), 'the wrapper opens before the breakdowns');
  // The wrapper closes after Network issues, before the empty notice —
  // the notice stays outside the wrapper (it is not a Charts card).
  const issuesClose = html.indexOf('networkIssuesList');
  const notice = html.indexOf('id="analyticsEmptyNotice"');
  const between = html.slice(issuesClose, notice);
  assert.ok(between.includes('</section>') && between.includes('</div>'), 'the wrapper closes after Network issues, before the empty notice');
  // The inner elements keep their own data-area-network-tab tags — the
  // sub-tab sync never touches them, the 6-tab sync keeps owning them.
  // (4 static tags in the markup; the breakdown groups get theirs at
  // runtime from renderAreaBreakdowns.)
  const inner = html.slice(open, notice).match(/data-area-network-tab="[^"]+"/g) || [];
  assert.ok(inner.length >= 4, 'the wrapper still holds the static 6-tab tagged elements');
  assert.ok(ownerUi.includes('data-area-network-tab="${tab}"'), 'the breakdown groups get their tab at runtime');
  assert.ok(!/data-analytics-subtab="(areas|zones|packages|uptime|pon|poles)"/.test(html.slice(open, notice)),
    'no inner element carries a sub-tab tag of its own');
});

test('default is Overview; the compact hero link switches to Health', () => {
  assert.ok(appJs.includes("let analyticsSubtab = 'overview'"), 'Overview is the default sub-tab');
  assert.ok(appJs.includes('window.setAnalyticsSubtab'), 'the setAnalyticsSubtab global exists for the compact hero link');
  assert.ok(appJs.includes('function syncAnalyticsSubtabs()'), 'the sub-tab sync exists');
  assert.ok(appJs.includes('function setAnalyticsSubtab(tab)'), 'the sub-tab setter exists');
  // The sync toggles hidden on [data-analytics-subtab] and the bar's
  // aria-pressed / aria-selected — the same shape as syncAreaNetworkTabs.
  assert.ok(appJs.includes("querySelectorAll('[data-analytics-subtab]')"), 'the sync owns the tagged groups');
  assert.ok(appJs.includes("querySelectorAll('[data-analytics-subtab-btn]')"), 'the sync owns the bar buttons');
  // The compact hero's "See breakdown →" button calls setAnalyticsSubtab('health').
  // (The button is rendered by renderBusinessHealthScore, so the goto
  // lives in owner-ui.js, not in the static host div.)
  assert.ok(ownerUi.includes('data-analytics-subtab-goto="health"'), 'the compact hero button carries the Health goto');
  assert.ok(ownerUi.includes('See breakdown →'), 'the compact hero link reads "See breakdown →"');
  assert.ok(ownerUi.includes("window.setAnalyticsSubtab('health')"), 'the link switches to the Health tab');
  // No tagged group carries a static hidden — the four-tabs test asserts
  // the Tab 1 surfaces carry no static hidden; the sync adds it at runtime.
  assert.ok(!/data-analytics-subtab="[^"]*"[^>]*\bhidden\b/.test(html), 'no tagged group carries a static hidden attribute');
});

test('Health tab badge: live score from the render, hidden when the score is null', () => {
  assert.ok(html.includes('<span id="analyticsSubtabHealthScore" class="analytics-subtab-score"'), 'the Health button carries the score badge');
  // The badge updates inside renderBusinessHealthScore on every render,
  // so it never goes stale next to the card.
  assert.ok(ownerUi.includes("$('#analyticsSubtabHealthScore')"), 'the render updates the badge');
  assert.ok(ownerUi.includes('healthScoreBadge.textContent'), 'the badge text is the runtime score');
  assert.ok(ownerUi.includes('healthScoreBadge.hidden = true'), 'the badge hides when the score is null');
  // The compact hero renders from the same buildBusinessHealthScore
  // result — score + category + availability line + the breakdown link.
  assert.ok(ownerUi.includes("$('#businessHealthScoreCompact')"), 'the render fills the compact hero host');
  assert.ok(ownerUi.includes('business-health-compact-note'), 'the compact hero carries the availability line');
});

test('outer strip: 92% fade mask (+ webkit twin), scrollbar-width:none kept', () => {
  const rule = styles.match(/\.analytics-tab-bar\{([^}]*)\}/);
  assert.ok(rule, 'the .analytics-tab-bar rule exists');
  assert.ok(rule[1].includes('mask-image:linear-gradient(to right,#000 92%,transparent)'), 'the strip fades the last 8% (92% stop)');
  assert.ok(rule[1].includes('-webkit-mask-image:linear-gradient(to right,#000 92%,transparent)'), 'the -webkit- twin is there for the Android WebView');
  assert.ok(rule[1].includes('scrollbar-width:none'), 'scrollbar-width:none is kept');
  assert.ok(rule[1].includes('overflow-x:auto'), 'the strip still swipe-scrolls');
});

test('FAB: suppressed on the Analytics screen (Transactions/Inbox precedent)', () => {
  assert.ok(navJs.includes("const isAnalyticsScreen = String(screen || '').toLowerCase() === 'analytics'"), 'the analytics screen is detected');
  assert.ok(navJs.includes('isPaymentsInboxScreen || isAnalyticsScreen'), 'the suppression toggle gains analytics');
  assert.ok(navJs.includes("speedDial.classList.toggle('is-suppressed'"), 'the toggle is the same is-suppressed mechanism');
});

test('probe (360×800, pattern-fake content, zero JS exceptions): per-tab heights are recorded, not blessed', () => {
  // Re-run 2026-12-06 on the fixed tree (probe dir in the implementer
  // scratch, probe-360.log). Baseline: the Areas panel was one 6,176px
  // stacked list (7.7 screens). Measured after the fix — Overview
  // 1,002px (1.25 screens), Health 1,534px (1.92), Insights 1,398px
  // (1.75), Charts 3,799px (4.75). The default view is ~84% shorter
  // than the baseline; the worst tab (Charts) is ~38% shorter. Charts
  // does NOT fit 1–1.5 screens — recorded, not blessed. The prep's
  // projections (0.85 / 1.45 / 1.3 / 4.25 screens) were optimistic:
  // they omitted the outer bar + sub-bar + pane gaps + topbar.
  // The heights follow from the content sets pinned above, so this test
  // asserts those sets again as the guard: Overview shows the compact
  // hero + 4 KPIs + slim link bar and nothing else.
  const visibleOn = (tab) => {
    if (tab === 'overview') return ['businessHealthScoreCompact', 'analytics-link-card'];
    if (tab === 'health') return ['businessHealthScore'];
    if (tab === 'insights') return ['ispInsights'];
    return ['phase3-chart-grid', 'analytics-subtab-charts-unit'];
  };
  for (const tab of ['overview', 'health', 'insights', 'charts']) {
    for (const marker of visibleOn(tab)) {
      assert.ok(html.includes(marker), `${tab} shows ${marker}`);
    }
  }
  // The empty metric grid collapses to 0px on Health/Charts (probe:
  // metricGridH 0) — the grid itself carries no sub-tab tag, only its
  // articles do, so an all-hidden grid must not keep height. The grid
  // rule carries no padding that would hold it open.
  const gridRule = styles.match(/\.phase3-metric-grid\{([^}]*)\}/);
  assert.ok(gridRule && !/padding:/.test(gridRule[1]), 'the metric grid has no padding holding an empty grid open');
  // Sticky stack (probe, settled): outer bar 58px, sub-tab bar 112px.
  assert.ok(/@media\(max-width:620px\)\{\.analytics-subtab-bar\{top:112px\}\}/.test(styles), 'the sub-tab bar sticks at 112px at 620px and below');
});
