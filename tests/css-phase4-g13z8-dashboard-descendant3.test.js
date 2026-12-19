// CSS Phase 4 G13z8 — dashboard descendant-selector clip slice 3
// (dashboard.css only). G13y3/G13y9 took the descendant prose/cell
// targets; this slice takes the next candidate definition from the
// same audit: descendant selectors whose target text had no wrap
// cover from any base rule — the health/heatmap filter buttons, the
// active worklist tab badge, the worklist empty-state icon, the
// worklist footer buttons, the total-installation tiles and tile
// icon, the print card group, the home KPI icon tile, and the chart
// top bar. Census anywhere 345 to 357; break-word, ellipsis and
// nowrap design lines unmoved. Remaining uncovered descendants are
// svg/icon geometry, sibling border rows, display-none/print-hide
// rules, form controls, and amount/value lines whose base rules
// already carry wrap cover.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('G13z8-1: exact dashboard clip census after descendant slice 3', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368);
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
});

test('G13z8-2: filter button and badge descendant sites carry anywhere', () => {
  assert.match(ruleBody('.chart-card-health .health-filter-btn'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.chart-card-heatmap .heatmap-filter-btn'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.worklist-tab-btn.active .worklist-tab-badge'), /overflow-wrap:\s*anywhere;/);
});

test('G13z8-3: worklist descendant sites carry anywhere', () => {
  assert.match(ruleBody('.worklist-empty-state .empty-icon'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#workListModal .worklist-footer-actions .secondary-button'),
    /overflow-wrap:\s*anywhere;/,
  );
  assert.match(
    ruleBody('#workListModal .worklist-footer-actions .secondary-button'),
    /white-space:\s*normal;/,
  );
});

test('G13z8-4: tile, print and chart descendant sites carry anywhere', () => {
  assert.match(ruleBody('#totalInstallationSection .total-install-collected'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('#totalInstallationSection .total-install-written'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('#totalInstallationSection .total-install-not-written'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('#totalInstallationSection .total-install-tile-icon'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#billingDashboard .home-kpi-card,\n  #billingDashboard .morning-briefing-card,\n  #billingDashboard .home-today-card,\n  #billingDashboard .recent-payments-card,\n  #billingDashboard .expired-holds-card,\n  #billingDashboard .power-outage-card,\n  .briefing-slip'),
    /overflow-wrap:\s*anywhere;/,
  );
  assert.match(ruleBody('.home-kpi-card .ds-icon-tile'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.chart-svg-container .chart-top-bar'), /overflow-wrap:\s*anywhere;/);
});

test('G13z8-5: dashboard fences unmoved (hex zero, important held)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
  // Right-aligned amount cells stay untouched by this slice.
  assert.doesNotMatch(ruleBody('table td.text-right,\ntable th.text-right'), /overflow-wrap/);
});
