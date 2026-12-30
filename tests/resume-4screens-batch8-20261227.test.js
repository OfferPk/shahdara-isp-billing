import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateCustomerRosterCsv } from '../form-validation.js';
import { calculateDuesBridge, calculateMonthBridge } from '../dashboard.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const ownerUi = read('owner-ui.js');
const lang = read('nav-language.js');
const ref = new Date('2026-12-26T10:00:00+05:00');
const bill = (month, amount, payments = []) => ({ month, dueAmount: amount, dueDate: `${month}-05`, payments });

// Chief 2026-12-26 batch 8: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

test('QC draft carries the whole form, restore syncs conditionals', () => {
  for (const field of ['crossPayer', 'crossPayerName', 'crossRelationship', 'excessPurpose',
    'largeCashApprover', 'categoryTag', 'promiseLink', 'contributor', 'overrideReason',
    'splitSenderName', 'splitSenderDigits', 'splitOverrideReason']) {
    assert.match(qc, new RegExp(`${field}:`), field);
    assert.match(qc, new RegExp(`f\\.${field}`), field);
  }
  assert.match(qc, /Batch8 QC: restore the fields above/);
});

test('QC search debounce, Enter flush, lookup chip parity, recent skip', () => {
  assert.match(qc, /qcSearchTimer = setTimeout/);
  assert.match(qc, /flushQcSearch\(\);\n    const first/);
  assert.match(qc, /poolIds\.has\(c\.id\)/);
  assert.match(qc, /while searching, Recent is noise/);
  assert.match(qc, /qc_pick_aria/);
});

test('Due single-pass, lazy draft, template remembered, honest header', () => {
  assert.match(ownerUi, /Batch8 Due single-pass/);
  assert.match(ownerUi, /pillCounts\[row\.group\]/);
  assert.doesNotMatch(ownerUi, /pillBaseRows/);
  assert.match(ownerUi, /recoveryTemplateByCustomer/);
  assert.match(ownerUi, /Batch8 Due lazy draft/);
  assert.match(ownerUi, /recoveryShownCount===0\?'':/);
  assert.match(ownerUi, /due_summary_pending_all/);
  // Draft text builder itself untouched.
  assert.match(ownerUi, /createWhatsAppFollowupDraft\(whatsappPhoneFor\(customer\)/);
});

test('Customers archived export columns, no note, no passwords', () => {
  const archived = { id: 'a1', customerNumber: 9, name: 'Archived Fake', phone: '03001112222',
    mohalla: 'Bani', packageSpeed: '5 Mbps', monthlySellingAmount: 1500, serviceStatus: 'offline',
    archived: true, archivedAt: '2026-10-02T10:00:00', disconnectReason: 'shifted',
    disconnectNote: 'private-note-fake', wifiPassword: 'secret-fake',
    bills: [bill('2026-09', 1000)] };
  const active = { ...archived, id: 'a2', customerNumber: 10, name: 'Active Fake',
    archived: false, archivedAt: null, disconnectReason: '' };
  const csv = generateCustomerRosterCsv([archived, active], { billingMonth: '2026-12' });
  const [header, rowA, rowB] = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.match(header, /"Receipts Count","Archived","Archived Date","Disconnect Reason"$/);
  assert.match(rowA, /"Yes","2026-10-02","shifted"$/);
  assert.match(rowB, /"No","",""$/);
  assert.doesNotMatch(csv, /private-note-fake|secret-fake/);
  assert.match(app, /exportArchivedCustomerRosterCsvBtn/);
  assert.match(app, /rosterExportIsFiltered/);
  assert.match(app, /cust_no_matching_archived_only/);
  assert.match(read('index.html'), /id="exportArchivedCustomerRosterCsvBtn"/);
});

test('Dashboard dues count bridge exact partition, swap visible', () => {
  const state = { customers: [
    { id: 'a', customerNumber: 1, name: 'A Fake', monthlySellingAmount: 1000, bills: [bill('2026-12', 1000)] },
    { id: 'b', customerNumber: 2, name: 'B Fake', isFreeConnection: true, monthlySellingAmount: 1200, bills: [bill('2026-12', 1200)] },
    { id: 'c', customerNumber: 3, name: 'C Fake', monthlySellingAmount: 1200, bills: [bill('2026-11', 1200, [{ id: 'p1', date: '2026-11-03', amount: 1200, method: 'cash' }])] },
    { id: 'e', customerNumber: 5, name: 'E Fake', monthlySellingAmount: 0.4, bills: [bill('2026-12', 0.4)] },
  ] };
  const bridge = calculateDuesBridge(state, ref);
  assert.equal(bridge.kpiCount, 3);
  assert.equal(bridge.listCount, 2);
  assert.equal(bridge.freeCount, 1);
  assert.equal(bridge.missingOnlyCount, 1);
  assert.equal(bridge.roundingOnlyCount, 1);
  assert.equal(bridge.listCount,
    bridge.kpiCount - bridge.freeCount - bridge.roundingOnlyCount + bridge.missingOnlyCount);
  assert.match(app, /bridge\.countDifference !== 0/);
  assert.match(app, /openClean/);
  assert.match(read('dashboard-top-defaulters.js'), /openClean:/);
});

test('Dashboard month billed bridge exact partition', () => {
  const state = { customers: [
    { id: 'a', name: 'A Fake', bills: [bill('2026-12', 1000), bill('2026-12', 1000)] },
    { id: 'b', name: 'B Fake', archived: true, bills: [bill('2026-12', 500)] },
    { id: 'c', name: 'C Fake', bills: [bill('2026-12', 1500)] },
  ] };
  const bridge = calculateMonthBridge(state, '2026-12');
  // Batch24 Dashboard: copy receipt dedupe — dohra bill ek dafa
  // ginna jata hai, is liye KPI billed 400000 nahi deduped sach
  // 300000 hai (1000 + 500 archived + 1500); duplicate hissa
  // 100000 alag satar mein saaf dikhta hai, chhupta nahi.
  assert.equal(bridge.kpiBilledCents, 300000);
  assert.equal(bridge.archivedBilledCents, 50000);
  assert.equal(bridge.duplicateBilledCents, 100000);
  assert.equal(bridge.reportsBilledCents, 250000);
  assert.equal(bridge.reportsBilledCents,
    bridge.kpiBilledCents - bridge.archivedBilledCents);
});

test('Dashboard KPI aria labels, i18n keys EN+UR parity', () => {
  for (const key of ['dash_dues_bridge_count', 'dash_kpi_month_bridge_billed',
    'dash_kpi_today_aria', 'dash_kpi_dues_aria', 'due_summary_pending_all',
    'cust_export_archived', 'cust_no_matching_archived_only', 'qc_pick_aria']) {
    assert.equal((lang.match(new RegExp(`${key}:`, 'g')) || []).length, 2, key);
  }
  assert.match(app, /refreshKpiAria\('kpiCardMonth', 'dash_kpi_month_aria'\)/); // Batch19 aria asal figure + sub-lines samait
  assert.match(app, /03055669955|dash_kpi_active_aria/);
});
