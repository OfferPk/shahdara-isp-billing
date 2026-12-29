// Batch15 Dashboard: side-store dedupe + perf naap marks.
// Pattern-fake/source pins only — no customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const start = app.indexOf('function renderDashboard() {');
const end = app.indexOf('\nfunction initials(name)', start);
const seg = app.slice(start, end);

test('Batch15 Dashboard: side stores load once per render (lazy snapshot)', () => {
  for (const name of ['dashComplaints', 'dashTickets', 'dashShopSettlements', 'dashRoznamchaDays', 'dashInstallRequests']) {
    assert.ok(seg.includes(`const ${name} = dashOnce(`), name);
    assert.ok((seg.match(new RegExp(`${name}\\(\\)`, 'g')) || []).length >= 2, `${name} reused`);
  }
  for (const raw of ['loadComplaints()', 'loadTickets()', 'loadShopSettlements()', 'loadRoznamchaDays()', 'loadInstallRequests()']) {
    assert.ok(!seg.includes(raw), `raw ${raw} deduped`);
  }
});

test('Batch15 Dashboard: perf marks at calc/written/secondary/paint + summary', () => {
  for (const mark of ['isp-dashboard-start', 'isp-dashboard-kpi-calc', 'isp-dashboard-kpi-written', 'isp-dashboard-secondary-end', 'isp-dashboard-paint']) {
    assert.ok(app.includes(`'${mark}'`), mark);
  }
  assert.ok(app.includes('function ispPerfSummary()'));
  assert.ok(seg.includes('ispPerfHealthSuffix(ispPerfSummary())'), 'phone readout on health line'); // Batch18: suffix helper
  assert.ok(app.includes("t('dash_perf_render'"), 'perf render string wired');
  // KPI-written mark sits after KPI calc, before thermometer section.
  assert.ok(seg.indexOf('isp-dashboard-kpi-written') > seg.indexOf('calculateDashboardKpis'));
  assert.ok(seg.indexOf('isp-dashboard-kpi-written') < seg.indexOf('Monthly Collection Thermometer'));
});
