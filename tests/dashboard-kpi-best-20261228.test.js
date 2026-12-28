// Dashboard KPI hero (Chief 2026-12-28): layout only, ids/hisaab same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(index.includes('id="kpiCardMonth" style="grid-column:1/-1;order:-1'));
assert.ok(index.includes('linear-gradient(135deg,#064e3b,#047857)'));
for (const id of ['kpiTodayCollection','kpiMonthCollectionBilled','kpiTotalDue','cihCashTotal','dashboardActiveCustomers']) assert.ok(index.includes(`id="${id}"`), id);
console.log('dashboard-kpi-best: all pass');
