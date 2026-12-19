// CSS Phase 4 G13y9 — dashboard descendant-selector clip slice 2
// (dashboard.css only). G13y3 gave the first twelve descendant
// prose/cell targets explicit overflow-wrap anywhere; this slice
// takes the next twelve from the same audit: centred and padded
// table cells, the extra-large empty cell, print brand/headings/
// body text and the print slip status group, the total-installation
// KPI label override (its base rule is an ellipsis line; the scoped
// override already restores normal wrapping), the delinquency chart
// containers, the hisaab stat cell, and the recent-payment actions
// summary. Census anywhere 333 to 345 at that slice; G13z8 later took it to 357; break-word, ellipsis and
// nowrap design lines unmoved.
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

test('G13y9-1: exact dashboard clip census after descendant slice 2', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368);
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
});

test('G13y9-2: table cell descendant sites carry anywhere', () => {
  assert.match(ruleBody('table td.text-center,\ntable th.text-center'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('table td.dash-cell-pad,\ntable th.dash-cell-pad'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('table td.dash-cell-pad-lg,\ntable th.dash-cell-pad-lg'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('table td.dash-empty-cell-pad-xl'), /overflow-wrap:\s*anywhere;/);
});

test('G13y9-3: print descendant sites carry anywhere', () => {
  assert.match(ruleBody('#billingDashboard .briefing-brand-name'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#billingDashboard h2,\n  #billingDashboard h3,\n  #billingDashboard h4'),
    /overflow-wrap:\s*anywhere;/,
  );
  assert.match(ruleBody('#billingDashboard p,\n  #billingDashboard li'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#billingDashboard .home-kpi-card .ds-icon-tile,\n  .briefing-slip .briefing-brand-name,\n  .briefing-slip .text-success,\n  .briefing-slip .text-warning,\n  .briefing-slip .text-danger,\n  .briefing-slip'),
    /overflow-wrap:\s*anywhere;/,
  );
});

test('G13y9-4: container and label descendant sites carry anywhere', () => {
  assert.match(ruleBody('#totalInstallationSection .home-kpi-label'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('#totalInstallationSection .home-kpi-label'), /white-space:\s*normal;/);
  assert.match(
    ruleBody('.chart-card-delinquency .chart-with-topbar,\n.chart-card-delinquency .chart-svg-container'),
    /overflow-wrap:\s*anywhere;/,
  );
  assert.match(ruleBody('.hisaab-metric-grid .ds-stat'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.recent-payment-actions-menu > summary'), /overflow-wrap:\s*anywhere;/);
});

test('G13y9-5: dashboard fences unmoved (hex zero, important held)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
  // Right-aligned amount cells stay untouched by this slice.
  assert.doesNotMatch(ruleBody('table td.text-right,\ntable th.text-right'), /overflow-wrap/);
});
