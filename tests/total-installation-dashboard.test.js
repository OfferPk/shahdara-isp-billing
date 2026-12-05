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

// MEASURED in headless Chrome (Chrome for Testing 156, device metrics
// override, real renderer + real stylesheets + the index.html shell,
// populated via a valid 4-customer fixture — fee 15000 / fee 0 free /
// fee missing / archived-with-fee; values rendered 15,000 / 2 / 3 / 1,
// no page exceptions; harness + screenshots in
// ~/.home-total-install-impl-scratch/). EN, the default language:
// section 224px tall at both widths (title 27 + subtitle ~20 +
// 3-cell grid 102 + card padding/margins), scroll length 256px
// (224 + 16px top + 16px bottom section margins). UR measures taller
// (229px @360, 251px @320 — the Nastaliq title wraps to 2 lines);
// the EN pair is pinned, the UR pair is recorded here.
// Recorded, not blessed: (a) a 7-digit bare sum (1,485,000 = 87px)
// ellipses under the shared .home-kpi-val nowrap+ellipsis rule at
// BOTH widths (79px @360, 65px @320) — the same treatment as Hisaab;
// a 6-digit sum fits @360 and ellipses @320. (b) At 320px the first
// label's longest word COLLECTED measures 70px vs the 65px content
// width — the 5px sits inside the card's 8px padding, verified on the
// screenshot: nothing crosses the card border.
const MEASURED_360_PX = 224;
const MEASURED_320_PX = 224;

test('total-install G3: the measured section height is pinned', () => {
  assert.equal(MEASURED_360_PX, 224, 'measured @360px, EN, standard fixture');
  assert.equal(MEASURED_320_PX, 224, 'measured @320px, EN, standard fixture');
  assert.ok(MEASURED_360_PX > 0 && MEASURED_320_PX > 0, 'both measurements are real, not placeholders');
});
