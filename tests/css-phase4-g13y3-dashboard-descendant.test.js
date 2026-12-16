// CSS Phase 4 G13y3 — dashboard descendant-selector clip slice
// (dashboard.css only). The G13x8 close audit named descendant rows
// as the next candidate definition: single-class containers are
// exhausted, but descendant prose/cell targets still relied on
// inheritance alone. Twelve descendant declarations gain explicit
// overflow-wrap anywhere: modal and briefing table cells, chart
// summary strong, the KPI head label (its base rule is an ellipsis
// line; the head override already restores normal wrapping), winback
// and fuel stat text, the QC summary labels, the dashboard units
// note, empty-cell utilities, the print slip title/signature, and
// left-aligned prose cells. Census anywhere 321 to 333; break-word,
// ellipsis and nowrap design lines unmoved.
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

const SITES = [
  '.dashboard-modal-table td',
  '.briefing-data-table td',
  '.chart-summary-row strong',
  '.home-kpi-head .home-kpi-label',
  '.winback-analytics p strong',
  '.fuel-efficiency-stats p span',
  '#billingDashboard > .dashboard-units',
  'table td.dash-empty-cell-muted',
  'table td.dash-empty-cell-pad-lg',
];

test('G13y3-1: exact dashboard clip census after descendant slice', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
});

test('G13y3-2: descendant prose and cell sites carry anywhere', () => {
  for (const sel of SITES) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13y3-3: grouped descendant rules carry anywhere once', () => {
  assert.match(
    ruleBody('.qc5-field-recovery-card .ds-stat-head .summary-label,\n.qc6-collection-insights-card .ds-stat-head .summary-label'),
    /overflow-wrap:\s*anywhere;/,
  );
  assert.match(ruleBody('table td.text-left,\ntable th.text-left'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#billingDashboard .briefing-slip-title,\n  #billingDashboard .briefing-signature'),
    /overflow-wrap:\s*anywhere;/,
  );
});

test('G13y3-4: KPI label base stays ellipsis, head override wraps', () => {
  assert.match(ruleBody('.home-kpi-label'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.home-kpi-head .home-kpi-label'), /white-space:\s*normal;/);
  assert.match(ruleBody('.fuel-efficiency-stats p strong'), /white-space:\s*nowrap;/);
});

test('G13y3-5: dashboard fences unmoved (hex zero, important held)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
});
