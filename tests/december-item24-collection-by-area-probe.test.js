// December item 24 probe: duplicate "Collection by
// area" on Monthly Bills (parked replacement work).
// Monthly Bills and Monthly Report are two screens
// over one shared view, and the area section is one
// DOM subtree rendered once. Removing the duplicate
// from Bills is therefore a screen isolation rule,
// not a markup or render change, and it belongs in
// the existing isolation list in the main sheet.
// That sheet is busy in other lanes, so this probe
// pins the facts the one selector fix relies on, in
// a new file that touches no busy lane:
// 1. Both routes open the same view and the router
//    stamps the screen name the CSS keys off.
// 2. The runtime regroup moves the area section
//    into the Status panel, so a child combinator
//    under that panel really matches at runtime.
//    Static markup alone would suggest otherwise.
// 3. There is exactly one area section, one list
//    host and one drill filter chip outside it.
// 4. Recovery and Alerts already hide the section
//    through their not rules, Reports never hides
//    it, and Bills hides its sibling sections.
// 5. If the Bills selector for the section exists,
//    it is the child combinator form inside the
//    isolation list. This probe passes before and
//    after that selector lands, so the fix stays a
//    one selector change plus its own pin update.
// 6. Render and drill down stay wired, so hiding
//    the section on Bills cannot orphan the filter.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) =>
  fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const count = (src, needle) => src.split(needle).length - 1;

const BILLS_SEL =
  '#billingReportsView[data-report-screen="bills"]' +
  ' #reportsTabStatus > .mohalla-analytics';

test('D24P-1: bills and reports share one view, router stamps screen', () => {
  const router = read('screen-router.js');
  assert.ok(router.includes(
    "reports: { view: 'billingReportsView'"), 'reports view');
  assert.ok(router.includes(
    "bills: { view: 'billingReportsView'"), 'bills view');
  assert.ok(router.includes(
    "getElementById('billingReportsView')"), 'view lookup');
  assert.ok(router.includes(
    'reportsView.dataset.reportScreen = screen'), 'screen stamp');
  for (const name of ['bills', 'reports', 'recovery', 'alerts']) {
    assert.ok(router.includes("'" + name + "'"), name);
  }
});

test('D24P-2: regroup moves the area section into Status panel', () => {
  const app = read('app.js');
  const start = app.indexOf('function setupReportsTabs()');
  assert.ok(start >= 0, 'setupReportsTabs exists');
  const region = app.slice(start, start + 3000);
  const statusLine = region.split('\n')
    .find((line) => line.trim().startsWith('status:'));
  assert.ok(statusLine, 'status selector list');
  assert.equal(count(statusLine, "'.mohalla-analytics'"), 1,
    'section listed once, in Status');
  for (const tab of ['register:', 'compare:', 'closing:']) {
    const line = region.split('\n')
      .find((l) => l.trim().startsWith(tab));
    assert.ok(line && !line.includes('mohalla-analytics'), tab);
  }
  assert.ok(region.includes('panel.appendChild(el)'),
    'regroup appends into the panel');
  assert.ok(region.includes('reportsTab${'), 'panel id template');
});

test('D24P-3: one area section, one list host, one filter chip', () => {
  const html = read('index.html');
  assert.equal(count(html, 'class="mohalla-analytics"'), 1);
  assert.equal(count(html, 'id="mohallaAnalyticsList"'), 1);
  assert.equal(count(html, 'id="reportAreaFilterChip"'), 1);
  assert.ok(html.includes('data-i18n="mohalla_analytics_title"'));
  const section = html.indexOf('class="mohalla-analytics"');
  const chip = html.indexOf('id="reportAreaFilterChip"');
  assert.ok(chip > section, 'chip follows the section');
});

test('D24P-4: isolation list hides siblings, reports keeps section', () => {
  const css = read('styles.css');
  const bills = '#billingReportsView[data-report-screen="bills"]';
  assert.ok(css.includes(bills + ' .reports-tabs,'), 'tabs');
  assert.ok(css.includes(
    bills + ' .reports-tab-panel:not(#reportsTabStatus),'),
    'non status panels');
  assert.ok(css.includes(
    bills + ' #reportsTabStatus > #duesRecoveryPanel,'),
    'recovery sibling');
  assert.ok(css.includes(
    bills + ' #reportsTabStatus > #smartAlertsPanel {'),
    'alerts sibling closes the list');
  for (const name of ['recovery', 'alerts']) {
    const head = '#billingReportsView[data-report-screen="' +
      name + '"] #reportsTabStatus > :not(#';
    assert.ok(css.includes(head), name + ' not rule');
  }
  const reportsHide =
    '[data-report-screen="reports"]';
  for (const line of css.split('\n')) {
    if (line.includes(reportsHide)) {
      assert.ok(!line.includes('mohalla-analytics'),
        'reports never hides the section: ' + line.trim());
    }
  }
});

test('D24P-5: bills section selector, if present, is child form in list', () => {
  const css = read('styles.css');
  const hits = count(css, 'mohalla-analytics');
  assert.ok(hits === 0 || hits === 1,
    'section named at most once in the main sheet: ' + hits);
  if (hits === 1) {
    assert.ok(css.includes(BILLS_SEL + ',') ||
      css.includes(BILLS_SEL + ' {'),
      'exact child combinator selector in the list');
    const at = css.indexOf(BILLS_SEL);
    const listStart = css.indexOf(
      '#billingReportsView[data-report-screen="recovery"]' +
      ' .reports-tabs,');
    const listEnd = css.indexOf('display: none;', listStart);
    assert.ok(at > listStart && at < listEnd,
      'selector sits inside the isolation list');
  }
  assert.ok(!css.includes('#reportsTabStatus .mohalla-analytics'),
    'no descendant form that would hide nested copies');
});

test('D24P-6: render and drill down stay wired for reports', () => {
  const app = read('app.js');
  assert.ok(app.includes('function renderMohallaAnalytics(month)'));
  assert.ok(app.includes('buildMohallaAnalytics(state, month)'));
  assert.ok(app.includes('renderMohallaAnalytics(month);'),
    'render call site');
  assert.ok(app.includes('card.dataset.mohallaDrilldown'),
    'card drill down');
  assert.ok(app.includes("$('#reportAreaFilterChip')"),
    'chip handler host');
});
