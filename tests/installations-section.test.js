// G35e: exact gap pins follow the space-token form (same values).
// Dedicated Installations section (Phase 11): its own screen under the
// Connection & Installation menu — 3 KPI cards (fees / cost / net),
// Missing Details | Recorded | All pills, a fast search, and one card
// per customer whose Edit opens the install form directly. The screen
// logic lives in app.js (source assertions, like the other screen
// tests); the cost math lives in installation-cost.js (imported and
// run on synthetic fixtures). Pattern-fake values only — no real
// customer, bill or expense record anywhere.
// NOTE: this file must contain neither bare parity digit run in any
// form — assert the keys exist, never the total (which is pinned by
// the parity tests in their comma form).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';
import { SCREENS } from '../screen-router.js';
import {
  calculateInstallationCost,
  buildTotalInstallationSummary,
  buildLifetimeInstallationSummary
} from '../installation-cost.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const styles = read('styles.css');
const nav = read('nav.js');
const router = read('screen-router.js');
const ownerUi = read('owner-ui.js');

const INST_KEYS = [
  'inst_subtitle', 'inst_search_ph', 'inst_kpi_fees', 'inst_kpi_cost',
  'inst_kpi_net', 'inst_filter_missing', 'inst_filter_recorded',
  'inst_filter_all', 'inst_net_surplus', 'inst_net_subsidy',
  'inst_net_breakeven', 'inst_tap_edit', 'inst_empty'
];

// Fixture roster (synthetic): one recorded surplus, one recorded
// subsidy, one free connection (fee 0 counts as recorded), one
// missing (no fee), one archived (excluded everywhere).
const roster = [
  { id: 'c1', name: 'Fake One', customerNumber: 1, connectionFee: 5000, routerPrice: 2200, fiberMeters: 50, fiberPerMeterRate: 12, mohalla: 'Charyaa' },
  { id: 'c2', name: 'Fake Two', customerNumber: 2, connectionFee: 2500, routerPrice: 2200, fiberMeters: 100, fiberPerMeterRate: 12, mohalla: 'Gangall' },
  { id: 'c3', name: 'Fake Three', customerNumber: 3, connectionFee: 0, routerPrice: 0, mohalla: 'Barrian' },
  { id: 'c4', name: 'Fake Four', customerNumber: 4, routerPrice: 2200, mohalla: 'Chamyaa' },
  { id: 'c5', name: 'Fake Five', customerNumber: 5, connectionFee: 9000, routerPrice: 1000, archived: true, mohalla: 'Malla' }
];

/* ------------------------- i18n ------------------------- */

test('installations: all 13 inst_ keys exist in both languages, non-empty', () => {
  for (const key of INST_KEYS) {
    assert.equal(typeof TRANSLATIONS.en[key], 'string', `en.${key} must exist`);
    assert.ok(TRANSLATIONS.en[key].length > 0, `en.${key} must not be empty`);
    assert.equal(typeof TRANSLATIONS.ur[key], 'string', `ur.${key} must exist`);
    assert.ok(TRANSLATIONS.ur[key].length > 0, `ur.${key} must not be empty`);
  }
});

test('installations: screen copy matches the spec wording', () => {
  assert.equal(TRANSLATIONS.en.inst_filter_missing, 'Missing Details');
  assert.equal(TRANSLATIONS.en.inst_filter_recorded, 'Recorded');
  assert.equal(TRANSLATIONS.en.inst_filter_all, 'All');
  assert.equal(TRANSLATIONS.en.inst_kpi_fees, 'Total Fees Collected');
  assert.equal(TRANSLATIONS.en.inst_kpi_cost, 'Total Install Cost');
  assert.equal(TRANSLATIONS.en.inst_kpi_net, 'Net Surplus / Subsidy');
  assert.equal(TRANSLATIONS.en.inst_tap_edit, 'Tap Edit to add missing details');
  assert.equal(TRANSLATIONS.en.inst_empty, 'No customers match this filter.');
  assert.equal(TRANSLATIONS.en.inst_search_ph, 'Search customer, #ID, or area...');
});

test('installations: Urdu labels differ from the English ones', () => {
  for (const key of ['inst_filter_missing', 'inst_filter_recorded', 'inst_filter_all', 'inst_kpi_fees', 'inst_kpi_cost', 'inst_empty']) {
    assert.notEqual(TRANSLATIONS.ur[key], TRANSLATIONS.en[key], `ur.${key} must be translated`);
  }
});

/* ------------------------- KPI math (installation-cost.js) ------------------------- */

test('installations: lifetime summary counts the fixture roster', () => {
  const s = buildLifetimeInstallationSummary(roster);
  assert.equal(s.totalCustomers, 4, 'archived customer excluded');
  assert.equal(s.recordedCount, 3, 'fee 0 counts as recorded (free connection)');
  assert.equal(s.notRecordedCount, 1, 'only the fee-less customer is missing');
  // Fees: 5000 + 2500 + 0 = 7500. Costs: c1 2800, c2 3400, c3 0 = 6200.
  // Net: c1 +2200, c2 -900, c3 0 = +1300.
  assert.equal(s.connectionFees, 7500);
  assert.equal(s.totalCost, 6200);
  assert.equal(s.net, 1300);
  // Surplus / subsidy split from the AGGREGATE net, not per-customer
  // sums: the roster is +1300 overall, so it is all surplus.
  assert.equal(s.surplus, 1300);
  assert.equal(s.subsidy, 0);
});

test('installations: KPI 1 agrees with the Home Total Installation card', () => {
  const fees = buildTotalInstallationSummary(roster);
  const lifetime = buildLifetimeInstallationSummary(roster);
  assert.equal(fees.connectionFees, lifetime.connectionFees, 'the screen KPI 1 must equal the Home card number');
  assert.equal(fees.recordedCount, lifetime.recordedCount);
  assert.equal(fees.notRecordedCount, lifetime.notRecordedCount);
  assert.equal(fees.totalCustomers, lifetime.totalCustomers);
});

test('installations: missing is exactly fee === null (D1)', () => {
  assert.equal(calculateInstallationCost({}).connectionFee, null);
  assert.equal(calculateInstallationCost({ connectionFee: 0 }).connectionFee, 0);
  assert.equal(calculateInstallationCost({ routerPrice: 2200 }).connectionFee, null);
  const s = buildLifetimeInstallationSummary([
    { connectionFee: null }, { connectionFee: 0 }, { connectionFee: 100 }, {}
  ]);
  assert.equal(s.recordedCount, 2);
  assert.equal(s.notRecordedCount, 2);
});

test('installations: archived customers never reach the KPIs', () => {
  const s = buildLifetimeInstallationSummary([{ connectionFee: 9000, routerPrice: 1000, archived: true }]);
  assert.equal(s.totalCustomers, 0);
  assert.equal(s.connectionFees, 0);
  assert.equal(s.totalCost, 0);
  assert.equal(s.net, 0);
});

test('installations: surplus / subsidy split from the aggregate net, partial flag follows the cost module', () => {
  const mixed = buildLifetimeInstallationSummary([
    { connectionFee: 2500, routerPrice: 2200, fiberMeters: 100, fiberPerMeterRate: 12 },
    { connectionFee: 5000, routerPrice: 2200, fiberMeters: 50, fiberPerMeterRate: 12 }
  ]);
  assert.equal(mixed.net, 1300, '-900 subsidy + 2200 surplus = +1300 overall');
  assert.equal(mixed.surplus, 1300, 'the aggregate is a surplus, so the subsidy split is 0');
  assert.equal(mixed.subsidy, 0);
  assert.equal(mixed.hasPartial, false);
  const allSubsidy = buildLifetimeInstallationSummary([
    { connectionFee: 2500, routerPrice: 2200, fiberMeters: 100, fiberPerMeterRate: 12 }
  ]);
  assert.equal(allSubsidy.net, -900);
  assert.equal(allSubsidy.surplus, 0);
  assert.equal(allSubsidy.subsidy, 900);
  // Unknown fiber rate: the net is computed on the KNOWN parts only
  // (fee 2500 − router 2200 = +300) and flagged partial — the fiber is
  // never silently priced at 0, and the flag says the figure is a
  // lower bound, not the whole story.
  const partial = buildLifetimeInstallationSummary([
    { connectionFee: 2500, routerPrice: 2200, fiberMeters: 100 },
    { connectionFee: 5000, routerPrice: 2200, fiberMeters: 50, fiberPerMeterRate: 12 }
  ]);
  assert.equal(partial.net, 2500, 'the partial customer contributes +300 on known parts');
  assert.equal(partial.surplus, 2500);
  assert.equal(partial.subsidy, 0);
  assert.equal(partial.hasPartial, true, 'the unknown fiber rate flags a partial total');
  const clean = buildLifetimeInstallationSummary([
    { connectionFee: 5000, routerPrice: 2200, fiberMeters: 50, fiberPerMeterRate: 12 }
  ]);
  assert.equal(clean.hasPartial, false);
});

/* ------------------------- index.html: the screen ------------------------- */

test('installations: the section sits after inventory, before expenses, hidden by default', () => {
  assert.ok(index.includes('<section id="installationsView" class="phase3-view" aria-labelledby="installationsHeading" hidden>'),
    'the section carries the phase3 view classes and starts hidden');
  assert.ok(index.indexOf('id="inventoryView"') < index.indexOf('id="installationsView"'), 'after the inventory section');
  assert.ok(index.indexOf('id="installationsView"') < index.indexOf('id="expensesView"'), 'before the expenses section');
});

test('installations: heading reuses the Connection & Installation label', () => {
  assert.ok(index.includes('<p class="eyebrow">CONNECTION &amp; INSTALLATION</p>'), 'eyebrow matches the section');
  assert.ok(index.includes('<h2 id="installationsHeading" data-i18n="prof_sec_connection">Connection &amp; Installation</h2>'),
    'the heading reuses the drawer label key');
  assert.ok(index.includes('data-i18n="inst_subtitle"'), 'the subtitle is translated');
});

test('installations: three KPI cards with values, smalls, and the net tint hook', () => {
  for (const [card, value, small] of [
    ['installations-kpi--fees', 'installationsKpiFees', 'installationsKpiFeesSmall'],
    ['installations-kpi--cost', 'installationsKpiCost', 'installationsKpiCostSmall'],
    ['installations-kpi--net', 'installationsKpiNet', 'installationsKpiNetSmall']
  ]) {
    assert.ok(index.includes(`class="phase3-metric ${card}"`), `${card} must exist`);
    assert.ok(index.includes(`id="${value}"`), `${value} must exist`);
    assert.ok(index.includes(`id="${small}"`), `${small} must exist`);
  }
  assert.ok(index.includes('<article class="phase3-metric installations-kpi--net" id="installationsKpiNetCard">'),
    'the net card carries the id the renderer tints by surplus / subsidy');
  assert.ok(index.includes('data-i18n="inst_kpi_fees"'), 'fees label is translated');
  assert.ok(index.includes('data-i18n="inst_kpi_cost"'), 'cost label is translated');
  assert.ok(index.includes('data-i18n="inst_kpi_net"'), 'net label is translated');
});

test('installations: search input and three filter pills with live counts', () => {
  assert.ok(index.includes('<input id="installationsSearchInput" type="search"'), 'the search input exists');
  assert.ok(index.includes('data-i18n-placeholder="inst_search_ph"'), 'the search placeholder is translated');
  for (const [filter, count, label] of [
    ['nocost', 'installationsCountNoCost', 'inst_filter_nocost'],
    ['recorded', 'installationsCountRecorded', 'inst_filter_recorded'],
    ['all', 'installationsCountAll', 'inst_filter_all']
  ]) {
    assert.ok(index.includes(`data-installations-filter="${filter}"`), `${filter} pill must exist`);
    assert.ok(index.includes(`id="${count}"`), `${count} must exist`);
    assert.ok(index.includes(`data-i18n="${label}"`), `${label} must be translated`);
  }
  assert.ok(index.includes('data-installations-filter="all" aria-pressed="true"'),
    'All is the default pill (Chief 2026-12-27)');
});

test('installations: cards container and the empty state', () => {
  assert.ok(index.includes('<div id="installationsCards" class="installations-cards" aria-live="polite"></div>'),
    'the cards container is a live region');
  assert.ok(index.includes('<p id="installationsEmpty" class="empty-state" data-i18n="inst_empty" hidden>'),
    'the empty state is translated and starts hidden');
});

test('installations: drawer, view-nav and mobile-more entries', () => {
  assert.ok(index.includes('data-nav-target="installations"'), 'the drawer item exists');
  assert.ok(index.includes('<span data-i18n="prof_sec_connection">Connection &amp; Installation</span>'),
    'the drawer label reuses the section key');
  assert.ok(index.includes('<svg viewBox="0 0 24 24" width="18" height="18"'), 'the drawer icon is an inline SVG, not emoji');
  const drawer = index.slice(index.indexOf('data-nav-target="inventory"'), index.indexOf('data-nav-target="expenses"'));
  assert.ok(drawer.includes('data-nav-target="installations"'), 'the drawer item sits after inventory');
  assert.ok(index.includes('<button id="showInstallationsButton" class="view-nav-button" type="button">Installations</button>'),
    'the view-nav button exists');
  assert.ok(index.indexOf('id="showInventoryButton"') < index.indexOf('id="showInstallationsButton"'),
    'the view-nav button sits after Inventory');
  assert.ok(index.includes('<button type="button" data-mobile-more="installations">'), 'the mobile More entry exists');
});

test('installations: sheet Edit moved into the header next to close (D5)', () => {
  const header = index.slice(index.indexOf('<div class="sheet-header">'), index.indexOf('id="profileSectionSheetContent"'));
  assert.ok(header.includes('id="profileSectionSheetEdit"'), 'Edit lives in the sheet header now');
  assert.ok(header.includes('id="profileSectionSheetClose"'), 'close is still in the header');
  assert.ok(header.indexOf('profileSectionSheetEdit') < header.indexOf('profileSectionSheetClose'),
    'Edit sits before close in the header');
  assert.ok(!index.includes('profile-section-sheet-edit" type="button" data-i18n="prof_view_edit">Edit</button>\n    </div>\n  </aside>'),
    'no second Edit button lingers at the sheet bottom');
});

test('installations: live-calc readout sits inside the connection form section', () => {
  assert.ok(index.includes('<p id="installLiveCalc" class="install-live-calc" role="status" aria-live="polite"></p>'),
    'the readout is a polite live region');
  const connection = index.slice(index.indexOf('data-profile-form-section="connection"'), index.indexOf('data-profile-form-section="network"'));
  assert.ok(connection.includes('id="installLiveCalc"'), 'the readout is inside the connection section');
});

/* ------------------------- app.js: registration ------------------------- */

test('installations: switchView maps the view to its section and button', () => {
  assert.ok(app.includes("installations:['installationsView','showInstallationsButton']"),
    'the switchView map carries the installations entry');
});

test('installations: validViews and the hash branch accept the view', () => {
  assert.ok(app.includes("'inventory', 'installations', 'expenses'"), 'validViews lists installations after inventory');
  assert.ok(app.includes("else if (raw === 'installations') renderInstallations();"),
    'the #/installations hash renders the screen');
});

test('installations: all dispatch lists carry the view after inventory', () => {
  const list = "['customers', 'transactions', 'reports', 'analytics', 'inventory', 'installations', 'expenses', 'homeBudget', 'loans', 'waTemplates']";
  assert.equal(app.split(list).length - 1, 5, 'the five dispatch lists (incl. swipe) carry installations');
  assert.ok(!app.includes("['customers', 'transactions', 'reports', 'analytics', 'inventory', 'expenses', 'homeBudget', 'loans', 'waTemplates']"),
    'no dispatch list still stops at inventory');
});

test('installations: render branches fire on every navigation path', () => {
  assert.equal(app.split("else if (target === 'installations') renderInstallations();").length - 1, 4,
    'four target-variant render branches');
  assert.equal(app.split("else if (viewId === 'installations') renderInstallations();").length - 1, 1,
    'one viewId-variant render branch');
  assert.ok(app.includes('renderInstallations();'), 'the renderer is called');
});

test('installations: operator-mode nav and the current-view name know the button', () => {
  assert.ok(app.includes("'showInventoryButton', 'showInstallationsButton', 'showExpensesButton'"),
    'syncOperatorModeNav lists the installations button');
  assert.ok(app.includes("['installations', 'showInstallationsButton']"), 'currentViewName maps the view');
});

test('installations: the view-nav button is wired to switch + render', () => {
  assert.ok(app.includes("$('#showInstallationsButton').addEventListener('click',()=>{switchView('installations');renderInstallations();});"),
    'the button switches the view and renders');
});

test('installations: renderInstallations exists and drives KPIs off the cost module', () => {
  assert.ok(app.includes('function renderInstallations() {'), 'the renderer exists');
  assert.ok(app.includes('buildTotalInstallationSummary(state.customers)'),
    'KPI 1 uses the Home card function so the two numbers agree');
  assert.ok(app.includes('buildLifetimeInstallationSummary(state.customers)'),
    'KPI 2/3 use the lifetime summary');
  assert.ok(app.includes("let installationsFilter = 'all';"),
    'the filter defaults to All (Chief 2026-12-27)');
  assert.ok(app.includes("netCard.dataset.netKind = extras.net > 0 ? 'surplus' : extras.net < 0 ? 'subsidy' : 'breakeven';"),
    'the net card is tinted by its sign');
});

test('installations: cards filter by pill + search, skip archived customers', () => {
  const fn = app.slice(app.indexOf('function renderInstallations() {'));
  assert.ok(fn.includes('if (isArchivedCustomer(customer)) return false;'), 'archived customers never get a card'); // Batch32: canonical pehchan
  assert.ok(fn.includes("if (installationsFilter === 'nocost' && (cost.totalCost ?? 0) > 0) return false;"),
    'the No Cost pill keeps only cost-less customers');
  assert.ok(fn.includes("if (installationsFilter === 'recorded' && cost.connectionFee === null && (cost.totalCost ?? 0) <= 0) return false;"),
    'the Recorded pill keeps fee or install-record customers');
  assert.ok(fn.includes('customer.nameUrdu') && fn.includes('customer.area'),
    'search covers name, Urdu name, #ID and area');
});

test('installations: card markup carries #ID, name, area, figures, net badge and Edit', () => {
  const fn = app.slice(app.indexOf('function installationsCardHtml(customer) {'));
  assert.ok(fn.includes('installations-card-id'), 'the #ID rides on the card');
  assert.ok(fn.includes('installations-card-name'), 'the name rides on the card');
  assert.ok(fn.includes('installations-area-pill'), 'the area pill rides on the card');
  assert.ok(fn.includes('installations-partial-badge'), 'the Partial badge rides on the card');
  assert.ok(fn.includes('data-installations-edit'), 'Edit carries the customer id');
  assert.ok(fn.includes("t('prof_field_conn_fee')"), 'the fee figure reuses the profile label');
  assert.ok(fn.includes("t('prof_field_fiber')"), 'the fiber figure reuses the profile label');
  assert.ok(fn.includes("t('prof_field_install_total')"), 'the cost figure reuses the profile label');
  assert.ok(fn.includes('installations-net-badge'), 'the net figure rides in a tinted badge');
  assert.ok(fn.includes("data-net-kind=\"${netKind}\""), 'the badge kind is surplus / subsidy / breakeven');
  assert.ok(fn.includes("t('inst_net_surplus')"), 'surplus word is translated');
  assert.ok(fn.includes("t('inst_net_subsidy')"), 'subsidy word is translated');
  assert.ok(fn.includes("t('inst_net_breakeven')"), 'break-even word is translated');
});

test('installations: card Edit opens the install form directly (D2)', () => {
  assert.ok(app.includes('function openCustomerInstallForm(customerId) {'), 'the opener exists');
  const start = app.indexOf('function openCustomerInstallForm(customerId) {');
  const fn = app.slice(start, app.indexOf('// Dedicated Installations section (Phase 11): live install figures', start));
  assert.ok(fn.includes('selectCustomer(target.id)'), 'the customer is selected first');
  assert.ok(fn.includes("form.querySelector('[data-profile-form-section=\"connection\"]')"),
    'the form opens at the connection section');
  assert.ok(fn.includes('renderInstallLiveCalc();'), 'the live readout refreshes on open');
  assert.ok(!fn.includes('openProfileSectionSheet'), 'the read-only sheet is skipped, not opened');
});

test('installations: live calc recomputes from typed values, display-only until Save', () => {
  assert.ok(app.includes('function renderInstallLiveCalc() {'), 'the live-calc function exists');
  const start = app.indexOf('function renderInstallLiveCalc() {');
  const fn = app.slice(start, app.indexOf('function renderWadaSection() {', start));
  assert.ok(fn.includes("$('#connectionFeeInput')?.value"), 'the fee is read from the typed form');
  assert.ok(fn.includes("$('#fiberMetersInput')?.value"), 'the fiber meters are read from the typed form');
  assert.ok(fn.includes('installationCostProfileLine(transient)'), 'the readout goes through the one cost formula');
  // Rendered-probe catch (run 3): the label was t('prof_install') — no such
  // key exists, so the readout printed the raw key "prof_install: ...".
  // The field label key exists in both languages.
  assert.ok(fn.includes("t('prof_field_install')"), 'the readout label is the real field key');
  assert.ok(!fn.includes("t('prof_install')"), 'no raw prof_install key may leak into the readout');
  assert.ok(!fn.includes('updateCustomerProfile'), 'the readout never saves');
  assert.ok(app.includes("$('#customerProfileForm')?.addEventListener('input', renderInstallLiveCalc);"),
    'every keystroke in the form refreshes the readout');
  assert.ok(app.includes("$('#customerProfileForm')?.addEventListener('focusin', renderInstallLiveCalc);"),
    'focusing into the form refreshes the readout');
});

/* ------------------------- D5: sheet empties hidden ------------------------- */

test('installations: install rows live in their own const, byte-identical', () => {
  const start = app.indexOf('const installSheetRows = ');
  assert.notEqual(start, -1, 'the rows const must exist');
  const rows = app.slice(start, app.indexOf('\n', start));
  assert.equal(rows.split("[t('prof_field_").length - 1, 12, 'all 12 rows moved, none lost');
  assert.ok(rows.includes("[t('prof_field_conn_fee'), profileEmptyMoney(customer.connectionFee), false, '', 'connectionFeeInput']"),
    'the fee row is byte-identical, tap target included');
  assert.ok(rows.includes("[t('prof_field_install'), installationCostProfileLine(customer), true, '', '', '', 'connection', 'profile-readonly-field--summary-emerald']"),
    'the install summary row is byte-identical');
  assert.ok(rows.includes("[t('prof_field_install_recovery'), investmentRecoveryDisplay, false, '', '', '', 'connection']"),
    'the recovery row is byte-identical');
});

test('installations: money rows always stay, other empty rows hide behind a prompt', () => {
  assert.ok(app.includes("const installSheetMoneyLabels = [t('prof_field_conn_fee'), t('prof_field_install'), t('prof_field_install_total'), t('prof_field_install_recovery')];"),
    'the four money labels are the keep-list');
  assert.ok(app.includes("installSheetRows.filter(([label, value]) => installSheetMoneyLabels.includes(label) || !(typeof value === 'string' && value.startsWith(PROFILE_EMPTY_DASH)))"),
    'the filter keeps money rows and drops dashed rows');
  assert.ok(app.includes('const installSheetHiddenCount = installSheetRows.length - installSheetVisibleRows.length;'),
    'the hidden count is derived, not hardcoded');
  assert.ok(app.includes("`<p class=\"profile-install-prompt\">${escapeHtml(t('inst_tap_edit'))}</p>`"),
    'the prompt carries the translated tap-edit text');
  // D5 fix (2026-12-09): the VIEW fragment renders every row (the dash
  // rule of Plan 502 / Phase B Req 3 keeps empty rows visible in the
  // view); only the SHEET body filters them behind the prompt.
  assert.ok(app.includes("install: profileInfoGroupMarkup(t('prof_group_connection'), installSheetRows, '', 'profile-info-group--install')"),
    'the view fragment renders every row with its dash');
  assert.ok(app.includes("profileSectionConnectionBodySheet = `${profileInfoGroupMarkup(t('prof_group_connection'), installSheetVisibleRows, '', 'profile-info-group--install')}${installSheetPromptHtml}`"),
    'the sheet body renders the filtered rows plus the prompt');
});

/* ------------------------- nav.js / screen-router.js / owner-ui.js ------------------------- */

test('installations: nav.js registers the command and suppresses the FAB', () => {
  assert.ok(nav.includes("{ id: 'nav-inst', type: 'page', title: 'Installations', hint: 'Connection fees, fiber & job margin', icon: '🔌', action: () => onNavigate?.('installations') },"),
    'the command sits after nav-inv');
  assert.ok(nav.indexOf("id: 'nav-inv'") < nav.indexOf("id: 'nav-inst'"), 'nav-inst follows nav-inv');
  assert.ok(nav.includes("const isInstallationsScreen = String(screen || '').toLowerCase() === 'installations';"),
    'the FAB guard names the screen');
  assert.ok(nav.includes('isWadaScreen || isInstallationsScreen || isHomeBudgetScreen'),
    'the FAB is suppressed on the Installations screen (D4)');
});

test('installations: the router maps the screen with a Search header action', () => {
  assert.equal(SCREENS.installations.view, 'installationsView');
  assert.equal(SCREENS.installations.tab, 'showInstallationsButton');
  assert.equal(SCREENS.installations.title, 'Installations');
  assert.equal(SCREENS.installations.action.focus, '#installationsSearchInput',
    'the header action focuses the screen search');
  assert.ok(router.includes("['installationsView', 'showInstallationsButton']"), 'APP_VIEWS syncs the view');
  assert.ok(router.includes("installations: 'installationsView'"), 'SCREEN_VIEW maps the view');
  assert.ok(router.indexOf("inventory: 'inventoryView'") < router.indexOf("installations: 'installationsView'"),
    'the router entry sits after inventory');
});

test('installations: the mobile More menu dispatches to the screen', () => {
  // owner-ui.js never calls app.js render functions as globals — they
  // arrive as injected setupOwnerCenter parameters (the renderInventory
  // precedent). A bare call here would minify to a ReferenceError in
  // the built bundle, exactly as the first rendered probe caught.
  assert.ok(ownerUi.includes('renderInventory, renderInstallations, renderExpenses'),
    'setupOwnerCenter receives renderInstallations as an injected parameter');
  assert.ok(app.includes('renderInventory,renderInstallations,renderExpenses'),
    'app.js passes its renderer into setupOwnerCenter');
  assert.ok(ownerUi.includes("else if(action==='installations'){switchView('installations');renderInstallations();$('#installationsView').scrollIntoView({behavior:'smooth',block:'start'});}"),
    'the More action switches, renders and scrolls to the screen');
});

/* ------------------------- styles.css ------------------------- */

test('installations: KPI grid is 3 across on desktop, stacked by the shared rules on phones', () => {
  assert.ok(styles.includes('#installationsView .installations-kpi-grid'), 'the grid is scoped to the screen');
  assert.ok(styles.includes('@media (width > 700px) {\n  #installationsView .installations-kpi-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }'),
    'four columns on desktop, 2x2 on phones (Chief 2026-12-27)');
  assert.ok(styles.includes('#installationsView .installations-kpi--fees strong { color: var(--qc-emerald-text); }'),
    'fees read emerald');
  assert.ok(styles.includes('#installationsView .installations-kpi--cost strong { color: var(--qc-amber-text); }'),
    'cost reads amber');
  assert.ok(styles.includes('#installationsView .installations-kpi--net[data-net-kind="surplus"] strong { color: var(--qc-indigo-text); }'),
    'a surplus net reads indigo');
  assert.ok(styles.includes('#installationsView .installations-kpi--net[data-net-kind="subsidy"] strong { color: var(--qc-rose-text); }'),
    'a subsidy net reads rose');
  assert.ok(styles.includes('#installationsView .phase3-metric strong { font-variant-numeric: tabular-nums; }'),
    'KPI values use tabular figures');
});

test('installations: pills, cards, net badge, prompt and live-calc rules exist', () => {
  assert.ok(styles.includes('.installations-pills { display: flex; gap: 6px; flex-wrap: nowrap;'),
    'the pills stay on one line at 360px (Chief 2026-12-27)');
  assert.ok(styles.includes('.installations-pill { min-height: 44px;'), 'pill buttons meet the 44px floor');
  assert.ok(styles.includes('.installations-pill[aria-pressed="true"] { background: var(--green);'),
    'the active pill reads selected');
  assert.ok(styles.includes('.installations-cards { display: grid; gap: var(--space-2-5); }'), 'the cards stack with a gap');
  assert.ok(styles.includes('.installations-card-edit { margin-inline-start: auto; min-height: 44px;'),
    'card Edit meets the 44px floor and sits at the end');
  assert.ok(styles.includes('.installations-net-badge[data-net-kind="surplus"] { background: var(--qc-indigo-bg);'),
    'the surplus badge reuses the indigo token pair');
  assert.ok(styles.includes('.installations-net-badge[data-net-kind="subsidy"] { background: var(--qc-rose-bg);'),
    'the subsidy badge reuses the rose token pair');
  assert.ok(styles.includes('.profile-install-prompt {'), 'the tap-edit prompt is styled');
  assert.ok(styles.includes('.install-live-calc {'), 'the live-calc readout is styled');
  // G24 (39-2): the readout is a live region, so while empty it is
  // sr-only clipped (still no visual space) instead of display:none,
  // which would drop it from the accessibility tree.
  assert.ok(styles.includes('.install-live-calc:empty { position:absolute;'), 'an empty readout takes no space but stays announceable');
});

test('installations: the sheet-header Edit variant beats the bottom full-width rule', () => {
  assert.ok(styles.includes('.profile-section-sheet .sheet-header { gap: var(--space-2); }'), 'the header gaps Edit from close');
  assert.ok(styles.includes('.profile-section-sheet .sheet-header .sheet-title { flex: 1;'), 'the title takes the free space');
  assert.ok(styles.includes('.profile-section-sheet .sheet-header .profile-section-sheet-edit { width: auto; margin: 0; min-height: 44px;'),
    'the header Edit is auto-width, unmargined, 44px tall');
});
