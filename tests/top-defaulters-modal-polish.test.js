// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// Top Defaulters modal polish (2026-11-22, user decision): clipped
// header/close + KPI cards, name/bar collision in the debt-concentration
// chart, duplicate nested wrapper, legend crowding, uneven Actions drawer
// + semantic tints. Pins the fixed state; the stability tests pin what
// must survive untouched. Synthetic fixture only — no real customer
// names, no realistic phone numbers, no figures from any screenshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderTopDefaultersSvg } from '../dashboard-top-defaulters.js';

const html = fs.readFileSync(path.resolve('./index.html'), 'utf-8');
const stylesCss = fs.readFileSync(path.resolve('./styles.css'), 'utf-8');
const darkCss = fs.readFileSync(path.resolve('./dark-contrast.css'), 'utf-8');
const controller = fs.readFileSync(path.resolve('./dashboard-top-defaulters.js'), 'utf-8');
const tokensCss = fs.readFileSync(path.resolve('./tokens.css'), 'utf-8');
const lang = fs.readFileSync(path.resolve('./nav-language.js'), 'utf-8');

// Synthetic fixture: 3 accounts, mixed risk, one deliberately long name
// (28 chars — the old trim cut names to 14 chars + ellipsis).
const fixture = {
  accounts: [
    { id: 'CUST-A1', rank: 1, name: 'Longname Customer Alpha Beta', area: 'Shahdara', unpaidMonthsCount: 3, totalOutstanding: 4200, riskCategory: 'critical' },
    { id: 'CUST-A2', rank: 2, name: 'Medium Length Name Here', area: 'Shahdara', unpaidMonthsCount: 2, totalOutstanding: 2700, riskCategory: 'high' },
    { id: 'CUST-A3', rank: 3, name: 'Short Name', area: 'Shahdara', unpaidMonthsCount: 1, totalOutstanding: 900, riskCategory: 'moderate' },
  ],
  metrics: { topConcentrationPercent: 100, topDefaultersDues: 7800, totalReceivablesDues: 7800 },
};
const svg = renderTopDefaultersSvg(fixture);

function modalSlice() {
  const start = html.indexOf('id="topDefaultersModal"');
  const end = html.indexOf('<dialog', start + 1);
  return html.slice(start, end === -1 ? undefined : end);
}

// CSS rule bodies for rules whose selector text contains any needle.
function cssBodies(needles) {
  const out = [];
  const re = /([^{}]+)\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(stylesCss)) !== null) {
    if (needles.some((n) => m[1].includes(n))) out.push(m[2]);
  }
  return out.join(' ');
}

function svgRows() {
  // Mobile layout fix (2026-12-17): rows are HTML flex, not SVG <g>.
  const chunks = svg.split('<div class="td-bar-row"').slice(1);
  return chunks.map((c) => ({
    head: c.includes('td-bar-head'),
    name: (/<span class="td-bar-name">([^<]+)<\/span>/.exec(c) || [])[1] || '',
    meta: (/<div class="td-bar-meta">([^<]+)<\/div>/.exec(c) || [])[1] || '',
    amount: (/<span class="td-bar-amount[^"]*">(PKR [\d,]+)<\/span>/.exec(c) || [])[1] || '',
    barPct: Number((/td-bar-fill[^"]*" style="width: (\d+)%/.exec(c) || [])[1] || 0),
    order: [c.indexOf('td-bar-head'), c.indexOf('td-bar-meta'), c.indexOf('td-bar-track')],
  }));
}
const rows = svgRows();

test('modal polish: header has pt-4 top padding and the body owns the scroll', () => {
  // Mobile layout fix (2026-12-17): sticky header over a dialog scroll
  // leaked scrolled content above the header. The modal is now a flex
  // column: fixed header/footer, dedicated scrollable body.
  const header = /\.top-defaulters-modal\s+\.billing-modal-header\s*\{([^}]*)\}/.exec(stylesCss);
  assert.ok(header, 'no .top-defaulters-modal .billing-modal-header rule');
  const pad = /padding-top:\s*(?:(\d+)px|var\(--space-4\))/.exec(header[1]); // G38c: 16px is --space-4
  assert.ok(pad && (pad[1] === undefined || Number(pad[1]) >= 16), `header top padding must be >= 16px (pt-4) — got: ${header[1]}`);
  const shell = /#topDefaultersModal\[open\]\s*\{([^}]*)\}/.exec(stylesCss);
  assert.ok(shell && /display:\s*flex/.test(shell[1]) && /flex-direction:\s*column/.test(shell[1])
    && /overflow:\s*hidden/.test(shell[1]), 'open modal must be a flex column with overflow hidden');
  const body = /\.top-defaulters-modal\s+\.billing-modal-body\s*\{([^}]*)\}/.exec(stylesCss);
  assert.ok(body && /flex:\s*1/.test(body[1]) && /overflow-y:\s*auto/.test(body[1])
    && /min-height:\s*0/.test(body[1]), 'modal body must be the flex-1 scroll region');
  const fixedHeader = /#topDefaultersModal\s+\.billing-modal-header\s*\{([^}]*)\}/.exec(stylesCss);
  assert.ok(fixedHeader && /position:\s*static/.test(fixedHeader[1]),
    'header must be fixed in flow (static), not sticky over the scroll');
});

test('modal polish: chart rows are 2-row flex — name ellipsis, amount right, metadata, bar below', () => {
  assert.equal(rows.length, 3, `expected 3 chart rows, got ${rows.length}`);
  assert.ok(svg.includes('Longname Customer Alpha Beta'),
    'the long name must render in full in markup (CSS ellipsis clips it visually)');
  assert.ok(rows.every((r) => r.head && r.amount.startsWith('PKR ')), 'every row needs a flex head with amount');
  assert.ok(rows.every((r) => /Shahdara · \dm/.test(r.meta)), 'metadata row must carry area and age');
  for (const [i, r] of rows.entries()) {
    assert.ok(r.order[0] < r.order[1] && r.order[1] < r.order[2],
      `row ${i + 1}: head, then metadata, then bar`);
  }
  assert.equal(Math.max(...rows.map((r) => r.barPct)), 100, 'widest bar must be full width');
  const head = cssBodies(['.td-bar-head']);
  assert.ok(/display:\s*flex/.test(head) && /justify-content:\s*space-between/.test(head)
    && /align-items:\s*baseline/.test(head) && /gap:\s*var\(--space-2-5\)/.test(head), 'bar head must be the spec flex row');
  const name = cssBodies(['.td-bar-name']);
  assert.ok(/min-width:\s*0/.test(name) && /flex:\s*1/.test(name) && /text-overflow:\s*ellipsis/.test(name)
    && /white-space:\s*nowrap/.test(name), 'name must ellipsis-clip');
  const amount = cssBodies(['.td-bar-amount ']);
  assert.ok(/flex-shrink:\s*0/.test(amount) && /white-space:\s*nowrap/.test(amount)
    && /font-variant-numeric:\s*tabular-nums/.test(amount), 'amount must stay nowrap tabular');
});

test('modal polish: the duplicate outer chart wrapper card and title are gone; the chart keeps its own card', () => {
  const modal = modalSlice();
  assert.ok(!modal.includes('defaulters-chart-wrapper'),
    'the outer .defaulters-chart-wrapper div must be removed from the modal');
  assert.ok(!modal.includes('Top Defaulters Debt Concentration Chart'),
    'the outer h4 title must be removed (the SVG keeps its own title)');
  assert.ok(svg.includes('Top Defaulters Debt Concentration'),
    'the chart must keep its own title text');
  assert.ok(svg.includes('td-chart-card'),
    'the chart must keep its own card');
});

test('modal polish: the legend sits below the rows with a divider', () => {
  // 2026-12-17: HTML legend replaces the SVG legend geometry.
  assert.ok(svg.includes('td-chart-legend'), 'legend must render');
  assert.ok(svg.indexOf('td-chart-legend') > svg.lastIndexOf('td-bar-row'),
    'legend must come after the last bar row');
  const legend = cssBodies(['.td-chart-legend']);
  assert.ok(/border-top:/.test(legend) && /flex-wrap:\s*wrap/.test(legend),
    'legend needs its divider and wrap');
});

test('modal polish: Send Final Pre-Lock is a full-width WhatsApp-green primary button', () => {
  const modal = modalSlice();
  assert.ok(modal.includes('td-prelock-btn'),
    'the prelock button must carry the td-prelock-btn class');
  const rule = cssBodies(['.td-prelock-btn']);
  assert.ok(rule.length > 0, 'no .td-prelock-btn rule in styles.css');
  assert.ok(/background:\s*linear-gradient\(90deg,\s*var\(--color-whatsapp\),\s*var\(--roster-kist-active\)\)/.test(rule), // 2026-12-18 contrast: bright stop gave white label 1.98:1, deep stops pass
    'prelock must use the deep WhatsApp gradient stops so the white label passes contrast');
  assert.ok(/width:\s*100%/.test(rule), 'prelock must be full-width');
  assert.ok(/min-height:\s*44px/.test(rule), 'prelock must be at least 44px tall');
  assert.ok(/color:\s*var\(--color-neutral-0\)/.test(rule), 'prelock text must be white');
  assert.ok(/border-radius:\s*var\(--ds-radius\)/.test(rule), 'prelock must be rounded-xl (12px)');
  assert.ok(/font-weight:\s*600/.test(rule), 'prelock must be semibold');
});

test('modal polish: the remaining 7 action buttons share one balanced 2-column grid, no inner scrollbar', () => {
  const modal = modalSlice();
  assert.ok(!modal.includes('>Follow-up<'), 'Follow-up group label must be gone (flat grid)');
  assert.ok(!modal.includes('>Print / Export<'), 'Print / Export group label must be gone (flat grid)');
  assert.ok(modal.includes('td-actions-grid'), 'the flat .td-actions-grid container must exist');
  const gridStart = modal.indexOf('td-actions-grid');
  const gridEnd = modal.indexOf('</div>', gridStart);
  const gridHtml = modal.slice(gridStart, gridEnd === -1 ? undefined : gridEnd);
  for (const id of ['topDefaultersHideContactedBtn', 'topDefaultersLockDueBtn', 'topDefaultersZoneSheetBtn',
    'topDefaultersPrintA4Btn', 'topDefaultersPrintThermalBtn', 'topDefaultersExportCsvBtn',
    'topDefaultersCopyBriefingBtn']) {
    assert.ok(gridHtml.includes(`id="${id}"`), `${id} must sit inside .td-actions-grid`);
  }
  const rule = cssBodies(['.td-actions-grid']);
  assert.ok(/grid-template-columns:\s*(1fr 1fr|repeat\(2,)/.test(rule),
    `td-actions-grid must be a 2-column grid — got: ${rule}`);
  assert.ok(!/overflow-y/.test(rule), 'the grid itself must not own a scrollbar');
  const btnRule = cssBodies(['.td-actions-grid .secondary-button', '.td-actions-grid button']);
  assert.ok(/min-height:\s*44px/.test(btnRule), `grid buttons must share min-height: 44px — got: ${btnRule}`);
  assert.ok(modal.includes('td-action-wide'), 'Copy Briefing must carry the td-action-wide full-row class');
  const wideRule = cssBodies(['.td-action-wide']);
  assert.ok(/grid-column:\s*1\s*\/\s*-1/.test(wideRule), 'td-action-wide must span both columns');
});

test('modal polish: semantic tints — Lock Due rose, Thermal blue, Router Scripts rose + emerald, equal height', () => {
  const lockRule = cssBodies(['.td-btn-lock-due']);
  assert.ok(/background:\s*var\(--qc-rose-bg\)/.test(lockRule), 'Lock Due must use --qc-rose-bg');
  assert.ok(/color:\s*var\(--qc-rose-text\)/.test(lockRule), 'Lock Due must use --qc-rose-text');
  assert.ok(/border(-color)?:[^;]*var\(--qc-rose-border\)/.test(lockRule), 'Lock Due must use --qc-rose-border');
  const thermalRule = cssBodies(['.td-btn-thermal']);
  assert.ok(/background:\s*var\(--qc-blue-bg\)/.test(thermalRule), 'Thermal must use --qc-blue-bg');
  assert.ok(/color:\s*var\(--qc-blue-text\)/.test(thermalRule), 'Thermal must use --qc-blue-text');
  assert.ok(/border(-color)?:[^;]*var\(--qc-blue-border\)/.test(thermalRule), 'Thermal must use --qc-blue-border');
  const lockScriptRule = cssBodies(['.td-btn-mikrotik-lock']);
  assert.ok(/background:\s*var\(--qc-rose-bg\)/.test(lockScriptRule), 'MikroTik Lock must use --qc-rose-bg');
  assert.ok(/color:\s*var\(--qc-rose-text\)/.test(lockScriptRule), 'MikroTik Lock must use --qc-rose-text');
  const restoreRule = cssBodies(['.td-btn-mikrotik-restore']);
  assert.ok(/background:\s*var\(--qc-mint-bg\)/.test(restoreRule), 'MikroTik Restore must use --qc-mint-bg');
  assert.ok(/color:\s*var\(--qc-mint-strong-text\)/.test(restoreRule), 'MikroTik Restore must use --qc-mint-strong-text');
  assert.ok(/border(-color)?:[^;]*var\(--qc-mint-border\)/.test(restoreRule), 'MikroTik Restore must use --qc-mint-border');
  const modal = modalSlice();
  assert.ok(modal.includes('defaulters-action-group--wide'), 'Router Scripts group must stay full-width');
  assert.ok(/min-height:\s*44px/.test(lockScriptRule) && /min-height:\s*44px/.test(restoreRule),
    'both Router Scripts buttons must share min-height: 44px');
  // Dark mode: the prelock gradient becomes the same dark teal as the
  // other WhatsApp buttons (buttons-tint precedent), reusing hex that
  // already occurs in dark-contrast.css.
  assert.ok(/\[data-theme="dark"\] \.td-prelock-btn\s*\{[^}]*background:\s*var\(--roster-kist-active\)/.test(darkCss),
    'dark mode must give the prelock button the kist-active teal token (G45a)');
  assert.ok(/\[data-theme="dark"\] \.td-prelock-btn\s*\{[^}]*border-color:\s*var\(--color-brand-dark\)/.test(darkCss),
    'dark mode prelock border must be brand-dark token (G45a)');
});

test('modal polish: the header SVG X is the only close (id + classes + SVG X)', () => {
  const modal = modalSlice();
  const closeMatch = modal.match(/<button id="closeTopDefaultersModalBtn" class="close-btn td-close-btn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(closeMatch, 'closeTopDefaultersModalBtn missing');
  assert.ok(closeMatch[1].includes('<svg') && closeMatch[1].includes('M18 6 6 18'), 'close must be the SVG X (the sweep supersedes the user-specified ✕ exception)');
  assert.ok(!modal.includes('id="closeTopDefaultersSecondaryBtn"'), 'bottom Close must stay removed');
});

test('modal polish: all 10 action buttons stay inside the collapsed Actions <details>', () => {
  const modal = modalSlice();
  const detailsStart = modal.indexOf('<details class="defaulters-actions-details"');
  assert.ok(detailsStart >= 0, 'actions <details> must exist');
  const detailsTag = modal.slice(detailsStart, modal.indexOf('>', detailsStart));
  assert.ok(!detailsTag.includes(' open'), 'actions drawer must start collapsed');
  const detailsEnd = modal.indexOf('</details>', detailsStart);
  for (const id of ['topDefaultersExportCsvBtn', 'topDefaultersCopyBriefingBtn', 'topDefaultersLockDueBtn',
    'topDefaultersPrelockNoticeBtn', 'topDefaultersHideContactedBtn', 'topDefaultersMikrotikLockBtn',
    'topDefaultersMikrotikRestoreBtn', 'topDefaultersPrintA4Btn', 'topDefaultersPrintThermalBtn',
    'topDefaultersZoneSheetBtn']) {
    const pos = modal.indexOf(`id="${id}"`);
    assert.ok(pos > detailsStart && pos < detailsEnd, `${id} must stay inside the actions <details>`);
  }
  assert.ok(modal.indexOf('id="topDefaultersPrelockNoticeBtn"') < modal.indexOf('id="topDefaultersHideContactedBtn"'));
  assert.ok(modal.indexOf('id="topDefaultersHideContactedBtn"') < modal.indexOf('id="topDefaultersLockDueBtn"'));
});

test('modal polish: chart keeps legend strings and token fills', () => {
  // 2026-12-17: no viewBox any more — HTML rows; risk colours ride
  // --td-risk-* tokens in styles.css classes.
  for (const s of ['Critical (3m+ / 60d+)', 'High (2m / 30d+)', 'Moderate (1m)']) {
    assert.ok(svg.includes(s), `legend must keep "${s}"`);
  }
  for (const t of ['var(--td-risk-critical)', 'var(--td-risk-high)', 'var(--td-risk-moderate)']) {
    assert.ok(stylesCss.includes(t), `risk colour must keep coming from ${t}`);
  }
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(svg), 'chart markup must carry no raw hex');
  assert.ok(svg.includes('Top Debt:'), 'concentration badge must survive');
});

test('modal polish: compact header, KPI 2x2, 44px bar and 45dvh drawer cap are untouched', () => {
  assert.ok(stylesCss.includes('.top-defaulters-modal .billing-modal-header h2'), 'compact header h2 rule must exist');
  assert.ok(stylesCss.includes('font-size: 16px !important'), 'compact header h2 must stay 16px');
  assert.ok(stylesCss.includes('.top-defaulters-modal .urdu-subtitle'), 'subtitle one-line rule must exist');
  assert.ok(stylesCss.includes('grid-template-columns: 1fr 1fr'), 'KPI grid must stay 2x2 on phones');
  assert.ok(stylesCss.includes('min-height: 44px'), 'Actions summary bar must stay the slim 44px bar');
  assert.ok(stylesCss.includes('max-height: 45dvh'), 'open Actions drawer must stay capped at 45dvh');
});

test('modal polish: no new i18n key or token is needed — every label and tint token already exists', () => {
  assert.ok(lang.includes("prelock_open_btn: '📲 Send Final Pre-Lock WhatsApp Notice'"), 'prelock label must exist');
  assert.ok(lang.includes('cct_hide_contacted_today'), 'hide-contacted label must exist');
  assert.ok(lang.includes('zsheet_open_btn'), 'zone-sheet label must exist');
  for (const t of ['--qc-rose-bg:', '--qc-rose-border:', '--qc-rose-text:',
    '--qc-blue-bg:', '--qc-blue-border:', '--qc-blue-text:',
    '--qc-mint-bg:', '--qc-mint-border:', '--qc-mint-strong-text:']) {
    assert.ok(tokensCss.includes(t), `token ${t} must exist`);
  }
});

test('modal polish: the chart still renders every account, amounts and the footer totals', () => {
  assert.ok(svg.includes('Short Name'), 'chart must render the short name in full');
  for (const amt of ['PKR 4,200', 'PKR 2,700', 'PKR 900']) {
    assert.ok(svg.includes(amt), `chart must render ${amt}`);
  }
  for (const rank of ['#1 ', '#2 ', '#3 ']) {
    assert.ok(svg.includes(rank), `chart must render rank ${rank.trim()}`);
  }
  assert.ok(svg.includes('Top Accounts Dues:'), 'footer totals line must survive');
  const emptySvg = renderTopDefaultersSvg({ accounts: [], metrics: {} });
  assert.ok(emptySvg.includes('No delinquent accounts on record'), 'empty state must survive');
});

test('modal polish: the modal controller still opens, closes and wires every action', () => {
  assert.ok(controller.includes('showModalOnce'), 'open-once guard must survive');
  assert.ok(controller.includes("document.getElementById('dashboardOpenTopDefaultersBtn')"), 'analytics pill opener must survive');
  assert.ok(controller.includes("document.getElementById('quickActionTopDefaulters')"), 'quick-action opener must survive');
  assert.ok(controller.includes('closeTopDefaultersModalBtn'), 'close-button wiring must survive');
  assert.ok(controller.includes('topDefaultersPrelockNoticeBtn'), 'prelock wiring must survive');
  assert.ok(controller.includes('topDefaultersMikrotikLockBtn'), 'mikrotik-lock wiring must survive');
  assert.ok(controller.includes('topDefaultersMikrotikRestoreBtn'), 'mikrotik-restore wiring must survive');
  assert.ok(controller.includes('hideContactedOnly = !hideContactedOnly'), 'hide-contacted toggle must survive');
  assert.ok(controller.includes('`🔴 Lock Due (15th+) · ${count}`'), 'Lock Due live count must survive');
  assert.ok(controller.includes('chartContainer.innerHTML = renderTopDefaultersSvg(currentData)'), 'chart render call must survive');
});

test('modal polish: the wrapper CSS rule stays — two other modals share the class', () => {
  // Parent correction (2026-11-22): .defaulters-chart-wrapper is also
  // used by #areaCollectionsModal ("Area Revenue Performance
  // Comparison") and #packageRevenueModal ("Package Revenue Share &
  // Portfolio Distribution"), so the rule must NOT be deleted even
  // though this modal no longer uses the wrapper div.
  assert.ok(stylesCss.includes('.defaulters-chart-wrapper'), 'wrapper CSS rule must stay for the other modals');
  assert.ok(html.includes('id="areaCollectionsModal"'), 'area-collections modal must still exist');
  assert.ok(html.includes('id="packageRevenueModal"'), 'package-revenue modal must still exist');
  const areaAt = html.indexOf('id="areaCollectionsModal"');
  const pkgAt = html.indexOf('id="packageRevenueModal"');
  assert.ok(html.indexOf('defaulters-chart-wrapper', areaAt) > areaAt
    && html.indexOf('defaulters-chart-wrapper', areaAt) < pkgAt,
    'area-collections modal must still use the wrapper class');
  assert.ok(html.indexOf('defaulters-chart-wrapper', pkgAt) > pkgAt,
    'package-revenue modal must still use the wrapper class');
});
