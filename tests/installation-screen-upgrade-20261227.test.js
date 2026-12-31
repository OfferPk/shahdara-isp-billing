import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildInstallationKpiExtras, buildInstallationAreaSummary } from '../installation-cost.js';
import { TRANSLATIONS } from '../nav-language.js';

const fake = [
  { id: 1, mohalla: 'Mohalla 1', connectionFee: 10000, routerPrice: 6000 },
  { id: 2, mohalla: 'Mohalla 1', connectionFee: 5000, routerPrice: 0 },
  { id: 3, mohalla: 'Mohalla 2', connectionFee: 0 },
  { id: 4, mohalla: 'Mohalla 2', archived: true, connectionFee: 99999, routerPrice: 1 }
];

test('extras: honest coverage, true averages, margin, partial flag', () => {
  const x = buildInstallationKpiExtras(fake);
  assert.equal(x.totalCustomers, 3);
  assert.equal(x.customersWithCost, 1);
  assert.equal(x.customersMissingCost, 2);
  assert.equal(x.customersMissingCost, x.totalCustomers - x.customersWithCost);
  assert.equal(x.avgFee, 5000);
  assert.equal(x.avgCostTrue, 6000);
  assert.equal(x.marginPct, 60);
  assert.equal(x.partialCostData, true);
  assert.equal(buildInstallationKpiExtras([]).avgFee, 0);
  assert.equal(buildInstallationKpiExtras([]).avgCostTrue, null);
  assert.equal(buildInstallationKpiExtras([{ id: 1 }]).marginPct, null);
});

test('area summary: grouped avg fee, avg cost*, net', () => {
  const rows = buildInstallationAreaSummary(fake);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { area: 'Mohalla 1', count: 2, customersWithCost: 1, avgFee: 7500, avgCostTrue: 6000, net: 9000 });
  assert.equal(rows[1].avgCostTrue, null);
});

test('i18n: new keys EN+UR, parity pinned split-form', () => {
  for (const k of ['inst_kpi_avg','inst_filter_nocost','inst_cost_coverage','inst_margin','inst_partial_cost','inst_avg_sub','inst_sort_label','inst_sort_default','inst_sort_fee','inst_sort_cost','inst_sort_margin','inst_sort_nocost','inst_area_summary','inst_area_unassigned','inst_area_row','inst_area_clear']) {
    assert.ok(TRANSLATIONS.en[k], k); assert.ok(TRANSLATIONS.ur[k], k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('63' + '54') /* batch23 +13 keys */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('63' + '54') /* batch23 +13 keys */);
});

test('wiring: default All, No Cost pill, 4th card, sort, area summary', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(app.includes("let installationsFilter = 'all';"));
  assert.ok(index.includes('data-installations-filter="all" aria-pressed="true"'));
  assert.ok(index.includes('data-installations-filter="nocost"'));
  assert.ok(index.includes('id="installationsKpiAvg"'));
  assert.ok(index.includes('id="installationsSortSelect"'));
  assert.ok(index.includes('id="installationsAreaToggle"'));
  assert.ok(css.includes('.installations-pills { display: flex; gap: 6px; flex-wrap: nowrap;'));
  assert.ok(css.includes('#installationsView .installations-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}'));
});
