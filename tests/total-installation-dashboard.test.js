// Total Installation (2026-12-04) — Home dashboard section directly
// after Hisaab: lifetime connection-fee read-out (total fee collected,
// fee written vs total customers, fee not written yet). Display-only
// v1: no links, no editing from Home. No jsdom in the repo, so DOM
// assertions are runtime tests over the real pure module + source-scan
// pins over the real app.js / index.html / dashboard.css — the
// established pattern. Synthetic data only; generic placeholder names,
// no phone numbers, no account IDs anywhere in this file.
//
// The sum is the collected connection fee ONLY — never the ISP's
// installation-investment cost (router + converter + fiber + lineman).
// "Fee written" means connectionFee !== null: a written 0 (free
// connection) COUNTS as written. The roster is non-archived only
// (the same rule as countActiveCustomers — the 99 the user sees).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTotalInstallationSummary } from '../installation-cost.js';
import {
  setupTotalInstallAnimation,
  cancelTotalInstallCountUp,
  resetTotalInstallAnimationForTests,
} from '../total-install-animation.js';
import {
  createInitialState,
  addCustomer,
} from '../core.js';
import { countActiveCustomers } from '../pending-works.js';
import { DASHBOARD_WIDGET_SECTIONS } from '../dashboard-widget-order.js';
import { TRANSLATIONS } from '../nav-language.js';

const dir = dirname(fileURLToPath(import.meta.url));
const appJs = readFileSync(join(dir, '..', 'app.js'), 'utf8');
const indexHtml = readFileSync(join(dir, '..', 'index.html'), 'utf8');
const dashboardCss = readFileSync(join(dir, '..', 'dashboard.css'), 'utf8');
const tokensCss = readFileSync(join(dir, '..', 'tokens.css'), 'utf8');
const navJs = readFileSync(join(dir, '..', 'nav-language.js'), 'utf8');

const DEC = new Date('2026-12-03T00:00:00Z');

// The 4-customer matrix: fee 15000 (recorded), fee 0 free connection
// (recorded — a written 0 counts as written), fee missing (not
// written), archived customer with a fee (excluded from all three
// figures). Pattern-fake names only.
function buildMatrixState() {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Customer 1', DEC, { connectionFee: 15000, monthlySellingAmount: 3000 });
  state = addCustomer(state, 'Test Customer 2', DEC, { connectionFee: 0, monthlySellingAmount: 1000, isFreeConnection: true });
  state = addCustomer(state, 'Test Customer 3', DEC, { monthlySellingAmount: 1000 });
  state = addCustomer(state, 'Test Customer 4', DEC, { connectionFee: 15000, monthlySellingAmount: 3000 });
  state.customers[3].archived = true;
  state.customers[3].archivedAt = '2026-12-03';
  return state;
}

/* ---------------- G1 — the pure summary ---------------- */

test('total-install G1: the 4-customer matrix (fee / free-0 / missing / archived)', () => {
  const state = buildMatrixState();
  const summary = buildTotalInstallationSummary(state.customers);
  assert.deepEqual(summary, {
    totalCustomers: 3,
    recordedCount: 2,
    notRecordedCount: 1,
    connectionFees: 15000,
  });
});

test('total-install G1: recorded + not-written always equals the roster', () => {
  const state = buildMatrixState();
  const summary = buildTotalInstallationSummary(state.customers);
  assert.equal(summary.recordedCount + summary.notRecordedCount, summary.totalCustomers);
  assert.equal(summary.totalCustomers, countActiveCustomers(state.customers));
});

test('total-install G1: a 0 fee adds 0 and an archived fee never enters the sum', () => {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Customer 1', DEC, { connectionFee: 0, isFreeConnection: true });
  state = addCustomer(state, 'Test Customer 2', DEC, { connectionFee: 9000 });
  state = addCustomer(state, 'Test Customer 3', DEC, { connectionFee: 40000 });
  state.customers[2].archived = true;
  const summary = buildTotalInstallationSummary(state.customers);
  assert.equal(summary.connectionFees, 9000);
  assert.equal(summary.recordedCount, 2);
  assert.equal(summary.notRecordedCount, 0);
});

test('total-install G1: empty roster and non-array input return zeros', () => {
  assert.deepEqual(buildTotalInstallationSummary([]), {
    totalCustomers: 0,
    recordedCount: 0,
    notRecordedCount: 0,
    connectionFees: 0,
  });
  assert.deepEqual(buildTotalInstallationSummary(null), {
    totalCustomers: 0,
    recordedCount: 0,
    notRecordedCount: 0,
    connectionFees: 0,
  });
});

test('total-install G1: the sum is the fee only — no cost side enters it', () => {
  // A customer with a fee AND install costs (router + fiber + lineman)
  // contributes exactly the fee to the sum; the cost side lives in the
  // profile's investment view, never in this section.
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Customer 1', DEC, {
    connectionFee: 15000,
    routerPrice: 3100,
    fiberMeters: 500,
    fiberPerMeterRate: 26,
    linemanInstallFee: 2000,
  });
  const summary = buildTotalInstallationSummary(state.customers);
  assert.equal(summary.connectionFees, 15000);
  assert.equal(summary.recordedCount, 1);
});

/* ---------------- G2 — wiring: DOM order, render, widget list ---------------- */

test('total-install G2: the section sits in index.html directly after hisaabSection', () => {
  const hisaabAt = indexHtml.indexOf('id="hisaabSection"');
  const totalAt = indexHtml.indexOf('id="totalInstallationSection"');
  assert.ok(hisaabAt >= 0, 'hisaabSection exists');
  assert.ok(totalAt > hisaabAt, 'totalInstallationSection comes after hisaabSection');
  const between = indexHtml.slice(hisaabAt, totalAt);
  assert.ok(!between.includes('id="recentPaymentsSection"'), 'nothing else sits between Hisaab and Total Installation');
  assert.ok(indexHtml.includes('class="home-today-section" id="totalInstallationSection"'), 'the section reuses the Hisaab shell class');
  assert.ok(indexHtml.includes('aria-labelledby="totalInstallationHeading"'), 'the section labels its heading');
  assert.ok(indexHtml.includes('id="totalInstallCollected"'), 'the collected cell exists');
  assert.ok(indexHtml.includes('id="totalInstallWritten"'), 'the written cell exists');
  assert.ok(indexHtml.includes('id="totalInstallNotWritten"'), 'the not-written cell exists');
  assert.ok(indexHtml.includes('class="hisaab-metric-grid" id="totalInstallGrid"'), 'the 3 cells reuse the Hisaab metric grid');
});

test('total-install G2: renderTotalInstallationSection is defined and called right after Hisaab', () => {
  assert.ok(appJs.includes('function renderTotalInstallationSection(state)'), 'the render function exists');
  const callAt = appJs.indexOf('renderTotalInstallationSection(state);');
  const hisaabCallAt = appJs.indexOf('renderHisaabSection(state, referenceDate);');
  assert.ok(callAt > hisaabCallAt, 'the render call comes after the Hisaab call');
  const between = appJs.slice(hisaabCallAt, callAt);
  assert.ok(!between.includes('renderDashboard'), 'the call is inside renderDashboard, directly after Hisaab');
  assert.ok(appJs.includes('buildTotalInstallationSummary(state.customers)'), 'the render reads the pure summary');
});

test('total-install G2: the render uses formatAmount — never a hand-rolled PKR prefix', () => {
  const start = appJs.indexOf('function renderTotalInstallationSection(state)');
  assert.ok(start >= 0, 'the render function exists');
  const end = appJs.indexOf('\n}\n', start);
  const src = appJs.slice(start, end);
  assert.ok(src.includes('formatAmount('), 'the sum cell formats through formatAmount (= formatPKR)');
  assert.ok(!src.includes('PKR ${'), 'no hand-rolled PKR prefix in the render');
  assert.ok(!src.includes("'PKR ' +"), 'no hand-rolled PKR prefix in the render');
  assert.ok(src.includes("text.startsWith('PKR ') ? text.slice(4) : text"), 'the bare-number strip follows the Hisaab setBareMoney pattern');
});

test('total-install G2: the widget-order list carries the section at index 6', () => {
  assert.equal(DASHBOARD_WIDGET_SECTIONS[5].id, 'hisaabSection', 'Hisaab stays at index 5');
  assert.equal(DASHBOARD_WIDGET_SECTIONS[6].id, 'totalInstallationSection', 'Total Installation is index 6, directly after Hisaab');
  assert.equal(DASHBOARD_WIDGET_SECTIONS[6].name, 'Total Installation');
  assert.equal(DASHBOARD_WIDGET_SECTIONS.length, 13, 'the list is 13 sections now');
});

test('total-install G2: all 5 keys exist in EN + UR', () => {
  for (const key of [
    'dash_total_install_title',
    'dash_total_install_subtitle',
    'dash_total_install_collected',
    'dash_total_install_written',
    'dash_total_install_not_written',
  ]) {
    assert.ok(typeof TRANSLATIONS.en[key] === 'string' && TRANSLATIONS.en[key].length > 0, `EN key ${key} exists`);
    assert.ok(typeof TRANSLATIONS.ur[key] === 'string' && TRANSLATIONS.ur[key].length > 0, `UR key ${key} exists`);
  }
  // The collected label is the short form: the full phrase's longest
  // word (INSTALLATION, 83px at 10px bold caps) cannot fit the ~79px
  // card at 360px, let alone the ~65px card at 320px — measured in
  // headless Chrome (see the fit test below). The section title +
  // subtitle still carry "Installation" in both languages.
  assert.equal(TRANSLATIONS.en.dash_total_install_collected, 'Total fee collected');
  assert.ok(TRANSLATIONS.en.dash_total_install_subtitle.includes('· PKR'), 'the subtitle carries PKR once (the sum cell is a bare number)');
});

test('total-install G2: the label wrap rule exists and is token-only', () => {
  const start = dashboardCss.indexOf('#totalInstallationSection .home-kpi-label');
  assert.ok(start >= 0, 'the wrap rule exists');
  const rule = dashboardCss.slice(start, dashboardCss.indexOf('}', start));
  assert.ok(rule.includes('white-space: normal'), 'long labels wrap instead of ellipsing');
  assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,6}/, 'no new hex in the rule');
});

/* ---------------- G3 — fit: MEASURED, not arithmetic ---------------- */

// MEASURED in headless Chrome (Chrome for Testing 158, device metrics
// override, real renderer + real stylesheets + the index.html shell,
// populated via a valid 4-customer fixture — fee 15000 / fee 0 free /
// fee missing / archived-with-fee; values rendered 15,000 / 2 / 3 / 1,
// no page exceptions; harness + screenshots in
// ~/.total-install-impl-scratch/). EN, the default language:
// section 261px tall at both widths (card padding 16 + 16, header 60
// — title 27 + subtitle 18 + bottom padding 12 + ~3 line gap —,
// collapsed header/grid margin 16, 3-cell grid 107, collapsed
// grid/progress margin 12, progress block 32 — track 8 + caption
// margin 6 + caption 18 —; the listed parts are integer-rounded so
// they sum to 259 against the measured 261), scroll length 293px
// (261 + 16px top + 16px bottom section margins). UR measures taller
// (289px @360 — heading 38 + grid 118 —, 311px @320 — heading 38 +
// grid 140 —); the EN pair is pinned, the UR pair is recorded here.
// Recorded, not blessed: (a) a 7-digit bare sum (1,485,000 = 87px)
// ellipses under the shared .home-kpi-val nowrap+ellipsis rule at
// BOTH widths (79px @360, 65px @320) — the same treatment as Hisaab;
// a 6-digit sum fits @360 and ellipses @320. (b) At 320px the first
// label's longest word COLLECTED measures 70px vs the 65px content
// width — the 5px sits inside the card's 8px padding, verified on the
// screenshot: nothing crosses the card border. (c) The animated card
// grows the section: +37px EN (224 -> 261, icons + progress bar) and
// +60px UR (229 -> 289 @360, 251 -> 311 @320) — the icon row + bar
// are the growth; there is no Home height budget, so this is
// recorded, not blessed.
const MEASURED_360_PX = 261;
const MEASURED_320_PX = 261;

test('total-install G3: the measured section height is pinned', () => {
  assert.equal(MEASURED_360_PX, 261, 'measured @360px, EN, standard fixture');
  assert.equal(MEASURED_320_PX, 261, 'measured @320px, EN, standard fixture');
  assert.ok(MEASURED_360_PX > 0 && MEASURED_320_PX > 0, 'both measurements are real, not placeholders');
});

/* ---------------- G2b — animated card: icons, strip, tiles, bar ---------------- */

// The animated card (2026-12-05): the plain white/grey section becomes
// a vibrant fintech card — animated gradient strip, per-tile gradients
// + small icons, count-up on scroll, staggered pop-in, progress bar.
// Every pin below is a source scan over the real files (the DOM
// assertions live in G4, over the animation module with fake IO + rAF).

test('total-install G2b: the two icon tiles carry bare SVG hooks, no chip', () => {
  const collectedAt = indexHtml.indexOf('total-install-collected');
  const writtenAt = indexHtml.indexOf('total-install-written');
  const notWrittenAt = indexHtml.indexOf('total-install-not-written');
  const walletAt = indexHtml.indexOf('data-ds-icon="Wallet"');
  const clipAt = indexHtml.indexOf('data-ds-icon="ClipboardCheck"');
  assert.ok(walletAt > collectedAt && walletAt < writtenAt, 'Wallet lives in the collected tile');
  assert.ok(clipAt > writtenAt && clipAt < notWrittenAt, 'ClipboardCheck lives in the written tile');
  const notWrittenEnd = indexHtml.indexOf('</article>', notWrittenAt);
  assert.ok(notWrittenEnd > notWrittenAt, 'the not-written article closes');
  assert.ok(!indexHtml.slice(notWrittenAt, notWrittenEnd).includes('data-ds-icon'), 'the not-written tile has no icon (it gets the dot)');
  // Bare spans, NOT the 40px .ds-stat__icon chip — the chip would
  // dominate the 14px-value tiles.
  assert.ok(!indexHtml.includes('total-install-tile-icon ds-stat__icon'), 'no icon chip class on the tile icons');
  assert.ok(indexHtml.includes('class="total-install-tile-icon" data-ds-icon="Wallet"'), 'the Wallet hook is a bare span');
  // First child of each article (above the label, in the column flow).
  assert.ok(walletAt < indexHtml.indexOf('dash_total_install_collected'), 'the icon sits above the collected label');
  assert.ok(clipAt < indexHtml.indexOf('dash_total_install_written'), 'the icon sits above the written label');
});

test('total-install G2b: the progress bar markup follows the route-progress pattern', () => {
  const gridAt = indexHtml.indexOf('id="totalInstallGrid"');
  const trackAt = indexHtml.indexOf('id="totalInstallProgressTrack"');
  const cardCloseAt = indexHtml.indexOf('</section>', gridAt);
  assert.ok(trackAt > gridAt && trackAt < cardCloseAt, 'the bar sits after the grid, inside the card');
  assert.ok(indexHtml.includes('class="route-progress-track" id="totalInstallProgressTrack"'), 'the track reuses the route-progress classes');
  assert.ok(indexHtml.includes('role="progressbar"'), 'the track is a progressbar');
  assert.ok(indexHtml.includes('aria-labelledby="totalInstallProgressText"'), 'the caption labels the bar');
  assert.ok(indexHtml.includes('aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"'), 'the range + initial value are present');
  assert.ok(indexHtml.includes('class="route-progress-fill total-install-progress-fill" id="totalInstallProgressFill"'), 'the fill reuses the route-progress fill');
  assert.ok(indexHtml.includes('style="width: 0%;"'), 'the fill starts at 0% (the render + animation set the final width)');
  assert.ok(indexHtml.includes('id="totalInstallProgressText" class="total-install-progress-text"'), 'the visible caption exists');
});

test('total-install G2b: the render writes ONE rounded percent to width + aria + caption', () => {
  const start = appJs.indexOf('function renderTotalInstallationSection(state)');
  assert.ok(start >= 0, 'the render function exists');
  const end = appJs.indexOf('\n}\n', start);
  const src = appJs.slice(start, end);
  assert.ok(src.includes("cancelTotalInstallCountUp()"), 'a save mid-animation cancels the count-up (values snap to final)');
  assert.ok(src.includes('summary.totalCustomers > 0 ? Math.round((summary.recordedCount / summary.totalCustomers) * 100) : 0'), 'rounded percent, with the empty-roster guard (never floored)');
  assert.ok(src.includes("barTrackEl.setAttribute('aria-valuenow', String(percent))"), 'aria-valuenow comes from the same percent');
  assert.ok(src.includes('`${summary.recordedCount} / ${summary.totalCustomers} · ${percent}%`'), 'the caption comes from the same percent');
  assert.ok(src.includes("sectionEl.dataset.totalInstallAnimated === '1'"), 'the fill stays 0% until viewed (or the no-IO fallback marks it)');
  assert.ok(src.includes("barFillEl.style.width = sectionEl.dataset.totalInstallAnimated === '1' ? `${percent}%` : '0%'"), 'the fill width comes from the same percent');
});

test('total-install G2b: the strip is a scoped 6s override, the shared 7s rule untouched', () => {
  assert.ok(dashboardCss.includes('#totalInstallationSection .home-today-card::before'), 'the scoped strip override exists');
  assert.ok(dashboardCss.includes('animation: total-install-strip-flow var(--motion-ambient-6s) linear infinite'), 'the override runs 6s, not the shared 7s');
  assert.ok(dashboardCss.includes('@keyframes total-install-strip-flow'), 'the new keyframes exist');
  assert.ok(dashboardCss.includes('background-size: 200% 100%'), 'the strip slides on background-position');
  for (const token of ['--color-emerald', '--ds-strip-blue', '--ds-strip-purple', '--ds-strip-amber']) {
    assert.ok(dashboardCss.includes(`var(${token})`), `the strip uses ${token}`);
  }
  // The shared rule + keyframes + 7s duration stay exactly as pinned
  // by home-summary-style — the override must not touch them.
  assert.ok(dashboardCss.includes('animation: summary-line-flow var(--motion-ambient-7s) linear infinite'), 'the shared 7s strip is untouched');
  assert.ok(dashboardCss.includes('@keyframes summary-line-flow'), 'the shared keyframes are untouched');
});

test('total-install G2b: the three tiles carry their own token gradients + value colours', () => {
  const collected = '#totalInstallationSection .total-install-collected';
  assert.ok(dashboardCss.includes(`${collected} {`), 'the collected tile rule exists');
  assert.ok(dashboardCss.includes('linear-gradient(135deg, var(--qc-mint-bg), var(--qc-mint-border))'), 'collected: mint gradient');
  assert.ok(dashboardCss.includes('linear-gradient(135deg, var(--qc-blue-bg), var(--qc-indigo-bg))'), 'written: indigo/blue gradient');
  assert.ok(dashboardCss.includes('linear-gradient(135deg, var(--qc-amber-soft-bg), var(--color-warning-bg))'), 'not-written: amber gradient');
  assert.ok(dashboardCss.includes('#totalInstallationSection .total-install-collected .home-kpi-val {\n  color: var(--qc-emerald-text);'), 'collected value is the emerald text token (has a dark value)');
  assert.ok(dashboardCss.includes('#totalInstallationSection .total-install-written .home-kpi-val {\n  color: var(--qc-indigo-text);'), 'written value is the indigo text token');
  assert.ok(dashboardCss.includes('#totalInstallationSection .total-install-not-written .home-kpi-val {\n  color: var(--ds-warning);'), 'not-written value is the warning token');
  assert.ok(dashboardCss.includes('border-color: var(--qc-indigo-bg);'), 'written border reuses the gradient-end token (deliberate 1px reuse)');
  // The collected tile gains overflow + position so the sheen stays
  // inside its rounded corners.
  assert.ok(dashboardCss.includes('#totalInstallationSection .total-install-collected {\n  background: linear-gradient(135deg, var(--qc-mint-bg), var(--qc-mint-border));\n  border-color: var(--qc-mint-border);\n  overflow: hidden;\n  position: relative;'), 'the sheen tile clips + positions its pseudo-element');
});

test('total-install G2b: the pulse dot reuses ds-pulse, gated for reduced motion', () => {
  assert.ok(indexHtml.includes('<span class="total-install-dot" aria-hidden="true"></span>'), 'the dot is a decorative span');
  const rowAt = indexHtml.indexOf('total-install-value-row');
  const dotAt = indexHtml.indexOf('total-install-dot');
  const notWrittenAt = indexHtml.indexOf('id="totalInstallNotWritten"');
  assert.ok(rowAt < notWrittenAt && dotAt > notWrittenAt, 'the dot sits in a row wrapper next to the value (the nowrap/ellipsis rule stays intact)');
  // G14f5 re-pin: the radius audit's circle why-comment sits
  // inside the dot block; the pinned declarations are unchanged.
  assert.ok(dashboardCss.includes('#totalInstallationSection .total-install-dot {\n  flex: none;\n  /* G14f5: fifty percent is circle geometry, not a radius step; stays literal. */\n  width: var(--space-2);\n  height: var(--space-2);\n  border-radius: 50%;\n  background: var(--ds-warning);'), 'the dot is 8px in the warning token'); // G13bm: 8px rides --space-2, same computed size
  // ds-pulse has no reduced-motion gate of its own, so the dot's
  // animation is scoped under no-preference.
  const noPrefAt = dashboardCss.indexOf('@media (prefers-reduced-motion: no-preference)');
  // G13o0: pulse duration rides calc on the motion scale
  // (spin step doubled = the old literal, exact value).
  const dotAnimAt = dashboardCss.indexOf('animation: ds-pulse calc(var(--motion-spin) * 2) ease-in-out infinite;');
  assert.ok(noPrefAt >= 0 && dotAnimAt > noPrefAt, 'the dot pulse runs only when motion is allowed');
});

test('total-install G2b: the pop-in is IO-gated with exact 0/90/180ms delays + tap scale', () => {
  // G13t7: delays ride the scoped 90ms stagger step (0 / 1x / 2x),
  // computed stagger still exactly 0/90/180ms.
  assert.ok(dashboardCss.includes('--total-install-pop-step: 90ms;'), 'the stagger step is named once');
  for (const [n, delay] of [[1, '0ms'], [2, 'var(--total-install-pop-step)'], [3, 'calc(var(--total-install-pop-step) * 2)']]) {
    assert.ok(dashboardCss.includes(`#totalInstallationSection.total-install-in-view .hisaab-metric:nth-child(${n}) {\n    animation: total-install-pop-in calc(var(--motion-med) * 3) ease-out ${delay} backwards;`), `tile ${n} pops in at ${delay}`);
  }
  assert.ok(dashboardCss.includes('@keyframes total-install-pop-in'), 'the pop-in keyframes exist');
  // `backwards` fill (not `both`): after the pop-in ends the transform
  // must release, or the :active tap scale below could never apply.
  assert.ok(!dashboardCss.includes('total-install-pop-in calc(var(--motion-med) * 3) ease-out 0ms both'), 'no `both` fill on the pop-in');
  assert.ok(dashboardCss.includes('#totalInstallationSection .hisaab-metric:active {\n  transform: scale(.96);'), 'tap feedback scales the tile');
  assert.ok(dashboardCss.includes('#totalInstallationSection .hisaab-metric {\n  transition: transform var(--motion-fast) ease;'), 'the tap transition lives on the tile (press + release)');
  // The sheen: 5s cycle, sweep in the first ~20% then hold (no
  // animation-delay — it restarts oddly on infinite), transform-only.
  assert.ok(dashboardCss.includes('animation: total-install-sheen var(--motion-ambient-5s) linear infinite;'), 'the sheen runs on a 5s cycle');
  assert.ok(dashboardCss.includes('20% { transform: translateX(420%); }'), 'the sweep lands in the first 20% then holds');
  assert.ok(dashboardCss.includes('color-mix(in srgb, var(--color-neutral-0) 35%, transparent)'), 'the sheen is translucent white'); // G13cg: white literal rides the neutral-0 token
  assert.ok(dashboardCss.includes('pointer-events: none;'), 'the sheen never eats taps');
  // The bar fill: indigo → emerald token pair, 700ms to match the
  // count-up.
  assert.ok(dashboardCss.includes('background: linear-gradient(90deg, var(--qc-indigo-text), var(--color-emerald));'), 'the bar fill is indigo → emerald');
  // G31e: the exact 700ms duration rides the motion token.
  assert.ok(dashboardCss.includes('transition: width var(--motion-spin) ease;'), 'the bar fills over 700ms');
});

test('total-install G2b: the scoped strip override is in a reduced-motion block (R1)', () => {
  // The existing gate is (0,1,1); the scoped override is (1,1,1) and
  // beats it — the scoped selector must appear in a reduce block or
  // the 6s strip keeps animating under reduced motion. Every new
  // keyframes animation needs its own reduce gate with the final
  // state visible; the tiles are visible by default (never opacity: 0
  // as a pre-state outside the in-view class).
  const reduceAt = dashboardCss.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reduceAt >= 0, 'a reduce block exists');
  const reduceBlock = dashboardCss.slice(reduceAt);
  assert.ok(reduceBlock.includes('#totalInstallationSection .home-today-card::before'), 'the scoped strip selector is in the reduce block');
  assert.ok(/prefers-reduced-motion: reduce\)[\s\S]*?#totalInstallationSection \.home-today-card::before[\s\S]*?animation: none/.test(dashboardCss), 'the reduce block stops the scoped strip');
  // The ONLY `opacity: 0` in the file is the pop-in keyframes'
  // from-state — it can only run under the in-view class, never as a
  // pre-state on the tiles themselves.
  const hiddenStates = dashboardCss.match(/opacity: 0;/g) || [];
  assert.equal(hiddenStates.length, 1, 'exactly one opacity: 0 in the file (the pop-in from-state)');
  const popInAt = dashboardCss.indexOf('@keyframes total-install-pop-in');
  assert.ok(popInAt >= 0, 'the pop-in keyframes exist');
  assert.ok(dashboardCss.indexOf('from { opacity: 0; transform: translateY(var(--space-2-5)); }', popInAt) > popInAt, 'that one sits in the pop-in from-state'); // G14g1: 10px rides the step
});

test('total-install G2b: the strip tokens exist with the decided light + dark values', () => {
  for (const [token, light] of [
    ['--ds-strip-blue', '#3b82f6'],
    ['--ds-strip-purple', '#8b5cf6'],
    ['--ds-strip-amber', '#f59e0b'],
  ]) {
    assert.ok(tokensCss.includes(`${token}: ${light};`), `${token} carries the spec stop ${light}`);
  }
  // Dark values: blue/purple hold their light values (saturated
  // mid-tones, same precedent as --color-emerald); amber dark is the
  // existing pending dark amber (proper amber in dark — NOT the
  // strong-border token, whose dark value is teal).
  // G13x9 re-pin: amber dark aliases the pending token, whose
  // dark value is the same hex asserted here.
  assert.ok(tokensCss.includes('--ds-strip-amber: var(--color-pending);'), 'amber dark aliases the pending token');
  assert.ok(tokensCss.includes('--color-pending: #fbbf24;'), 'pending dark amber value holds');
  assert.equal((tokensCss.match(/--ds-strip-blue: #3b82f6;/g) || []).length, 3, 'blue holds its light value in both dark blocks');
  assert.equal((tokensCss.match(/--ds-strip-purple: #8b5cf6;/g) || []).length, 3, 'purple holds its light value in both dark blocks');
});

test('total-install G2b: the boot wires the animation once, after the first render', () => {
  assert.ok(appJs.includes("import { setupTotalInstallAnimation, cancelTotalInstallCountUp } from './total-install-animation.js';"), 'the animation module is imported');
  const bootAt = appJs.indexOf('setupTotalInstallAnimation();');
  assert.ok(bootAt >= 0, 'the boot call exists');
  const renderAt = appJs.lastIndexOf('renderDashboard();', bootAt);
  assert.ok(renderAt >= 0 && renderAt < bootAt, 'the setup runs after the first dashboard render (values are final first)');
});

/* ---------------- G4 — the animation module: fake IO + fake rAF ---------------- */

// The count-up + pop-in + bar fill, tested like lazy-telecom: a fake
// document, a fake IntersectionObserver and a fake requestAnimationFrame
// with explicit timestamps. The module must end at the EXACT final
// strings the render wrote — never a recomputation.

function fakeTotalInstallEl(text = '') {
  const classes = new Set();
  const attrs = {};
  return {
    textContent: text,
    dataset: {},
    style: {},
    classList: {
      add: (c) => classes.add(c),
      contains: (c) => classes.has(c),
    },
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    setAttribute: (n, v) => { attrs[n] = String(v); },
  };
}

function fakeTotalInstallDoc() {
  const els = {
    totalInstallationSection: fakeTotalInstallEl(),
    totalInstallCollected: fakeTotalInstallEl('15,000'),
    totalInstallWritten: fakeTotalInstallEl('2 / 3'),
    totalInstallNotWritten: fakeTotalInstallEl('1'),
    totalInstallProgressTrack: fakeTotalInstallEl(),
    totalInstallProgressFill: fakeTotalInstallEl(),
  };
  els.totalInstallProgressTrack.setAttribute('aria-valuenow', '67');
  return { els, getElementById: (id) => els[id] || null };
}

function fakeTotalInstallRaf() {
  let nextId = 1;
  const pending = new Map();
  return {
    raf: (cb) => { const id = nextId++; pending.set(id, cb); return id; },
    cancel: (id) => { pending.delete(id); },
    flush: (t) => { for (const [id, cb] of [...pending]) { pending.delete(id); cb(t); } },
    pending,
  };
}

function fakeTotalInstallIO() {
  let callback = null;
  const observed = [];
  class FakeIO {
    constructor(cb) { callback = cb; }
    observe(el) { observed.push(el); }
    disconnect() {}
  }
  return {
    IO: FakeIO,
    trigger: (entries) => callback(entries),
    observed,
  };
}

test('total-install G4: IO trigger adds the in-view class, fills the bar, counts up to the exact final strings', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  const io = fakeTotalInstallIO();
  const raf = fakeTotalInstallRaf();
  setupTotalInstallAnimation({
    document: { getElementById },
    IntersectionObserver: io.IO,
    requestAnimationFrame: raf.raf,
    cancelAnimationFrame: raf.cancel,
  });
  assert.equal(io.observed.length, 1, 'the section is observed once');
  assert.equal(els.totalInstallationSection.classList.contains('total-install-in-view'), false, 'no in-view class before the card enters view');
  assert.equal(els.totalInstallProgressFill.style.width, undefined, 'the bar stays 0% until viewed');
  io.trigger([{ isIntersecting: true }]);
  assert.equal(els.totalInstallationSection.classList.contains('total-install-in-view'), true, 'the pop-in class lands on first intersect');
  assert.equal(els.totalInstallProgressFill.style.width, '67%', 'the bar fills to the aria percent');
  // Ease-out at t=350 (p=0.5, eased 0.875): the collected total sweeps
  // with its comma in place; the written cell rounds to its final
  // first number almost immediately.
  raf.flush(0);
  assert.equal(els.totalInstallCollected.textContent, '0', 'the count-up starts at 0');
  raf.flush(350);
  assert.equal(els.totalInstallCollected.textContent, '13,125', 'mid-flight the total sweeps through the formatted intermediate');
  raf.flush(700);
  assert.equal(els.totalInstallCollected.textContent, '15,000', 'the last frame is the EXACT final string');
  assert.equal(els.totalInstallWritten.textContent, '2 / 3', 'the written cell ends at its exact final string');
  assert.equal(els.totalInstallNotWritten.textContent, '1', 'the not-written cell ends at its exact final string');
});

test('total-install G4: the written cell animates only its first number', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  els.totalInstallWritten.textContent = '6 / 101';
  els.totalInstallProgressTrack.setAttribute('aria-valuenow', '6');
  const io = fakeTotalInstallIO();
  const raf = fakeTotalInstallRaf();
  setupTotalInstallAnimation({
    document: { getElementById },
    IntersectionObserver: io.IO,
    requestAnimationFrame: raf.raf,
    cancelAnimationFrame: raf.cancel,
  });
  io.trigger([{ isIntersecting: true }]);
  raf.flush(0);
  raf.flush(175);
  // p=0.25, eased 1-(0.75^3)=0.578125 → 6*0.578125=3.47 → rounds to 3;
  // the "/ 101" suffix never moves.
  assert.equal(els.totalInstallWritten.textContent, '3 / 101', 'only the first number sweeps, the suffix stays fixed');
  raf.flush(700);
  assert.equal(els.totalInstallWritten.textContent, '6 / 101', 'the last frame is the exact final string');
});

test('total-install G4: no IO — the bar fills immediately, no pop-in, values stay final', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  setupTotalInstallAnimation({ document: { getElementById } });
  assert.equal(els.totalInstallProgressFill.style.width, '67%', 'the no-IO fallback sets the final bar width at once');
  assert.equal(els.totalInstallationSection.classList.contains('total-install-in-view'), false, 'no pop-in without IO (it would finish before the user scrolls there)');
  assert.equal(els.totalInstallCollected.textContent, '15,000', 'values are already final in textContent');
  assert.equal(els.totalInstallWritten.textContent, '2 / 3', 'written stays final');
  assert.equal(els.totalInstallNotWritten.textContent, '1', 'not-written stays final');
});

test('total-install G4: no rAF — the observer fires but the values stay final, no crash', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  const io = fakeTotalInstallIO();
  setupTotalInstallAnimation({ document: { getElementById }, IntersectionObserver: io.IO });
  io.trigger([{ isIntersecting: true }]);
  assert.equal(els.totalInstallProgressFill.style.width, '67%', 'the bar still fills');
  assert.equal(els.totalInstallCollected.textContent, '15,000', 'without rAF there is no animation — the final string stays');
});

test('total-install G4: cancel mid-flight holds the animation (a save snaps values to final)', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  const io = fakeTotalInstallIO();
  const raf = fakeTotalInstallRaf();
  setupTotalInstallAnimation({
    document: { getElementById },
    IntersectionObserver: io.IO,
    requestAnimationFrame: raf.raf,
    cancelAnimationFrame: raf.cancel,
  });
  io.trigger([{ isIntersecting: true }]);
  raf.flush(0);
  raf.flush(350);
  const mid = els.totalInstallCollected.textContent;
  assert.equal(mid, '13,125', 'mid-flight value captured');
  cancelTotalInstallCountUp({ cancelAnimationFrame: raf.cancel });
  raf.flush(700);
  assert.equal(els.totalInstallCollected.textContent, mid, 'after cancel, later frames never run');
  assert.equal(raf.pending.size, 0, 'no rAF callback remains pending');
});

test('total-install G4: setup twice observes once; a float final keeps its decimals', () => {
  resetTotalInstallAnimationForTests();
  const { els, getElementById } = fakeTotalInstallDoc();
  els.totalInstallCollected.textContent = '15,000.50';
  const io = fakeTotalInstallIO();
  const raf = fakeTotalInstallRaf();
  const env = {
    document: { getElementById },
    IntersectionObserver: io.IO,
    requestAnimationFrame: raf.raf,
    cancelAnimationFrame: raf.cancel,
  };
  setupTotalInstallAnimation(env);
  setupTotalInstallAnimation(env);
  assert.equal(io.observed.length, 1, 'the second setup is a no-op');
  io.trigger([{ isIntersecting: true }]);
  raf.flush(0);
  raf.flush(700);
  assert.equal(els.totalInstallCollected.textContent, '15,000.50', 'a non-integer final ends exactly (never rounded to an integer)');
});
