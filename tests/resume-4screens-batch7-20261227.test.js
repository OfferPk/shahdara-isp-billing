import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { healthyPickerState, countSkippedDamagedCustomers, getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { generateCustomerRosterCsv } from '../form-validation.js';
import { calculateDuesBridge } from '../dashboard.js';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';
import { buildSameNameIndex } from '../name-disambiguator.js';
import { billReminderMonthKey } from '../bill-reminder-tracker.js';
import { packageReminderMonthKey } from '../package-reminder-counter.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const ownerUi = read('owner-ui.js');
const lang = read('nav-language.js');
const ref = new Date('2026-12-26T10:00:00+05:00');
const bill = (month, amount, payments = []) => ({ month, dueAmount: amount, dueDate: `${month}-05`, payments });

// Chief 2026-12-26 batch 7: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

test('QC healthyState: identity stable, no-damaged is state itself', () => {
  const state = { customers: [{ id: 'f1', customerNumber: 1, name: 'Ali Fake', bills: [bill('2026-12', 1000)] }] };
  assert.equal(healthyPickerState(state).healthyState, state);
  assert.equal(healthyPickerState(state), healthyPickerState(state));
  assert.equal(countSkippedDamagedCustomers(state), 0);
  const damaged = { customers: [...state.customers, { id: 'x', customerNumber: '', name: '', bills: [] }, null] };
  const entry = healthyPickerState(damaged);
  assert.notEqual(entry.healthyState, damaged);
  assert.equal(entry.healthyState.customers.length, 1);
  assert.equal(entry.skippedDamaged, 2);
  assert.equal(healthyPickerState(damaged), entry);
  assert.deepEqual(getPendingCollectionCustomers(damaged, '', 'all', ref).map(c => c.id), ['f1']);
});

test('QC formatter cache + same-name index unchanged output', () => {
  assert.equal(billReminderMonthKey(ref), '2026-12');
  assert.equal(packageReminderMonthKey(ref), '2026-12');
  assert.match(read('bill-reminder-tracker.js'), /billReminderMonthFormat = new Intl\.DateTimeFormat/);
  const idx = buildSameNameIndex([
    { id: 'a', name: 'Ali Fake' }, { id: 'b', name: 'Ali Fake' }, { id: 'c', name: 'Solo Fake' },
  ]);
  assert.equal(idx.get('a').sharedWith, 1);
  assert.equal(idx.has('c'), false);
});

test('Due damaged records never throw, healthy total stands', () => {
  const healthy = { id: 'h1', customerNumber: 1, name: 'Healthy Fake', mohalla: 'Bani', bills: [bill('2026-12', 1000)] };
  const state = { customers: [null, healthy,
    { id: 'd1', name: 'Damaged Fake', mohalla: 5, bills: 'damaged' },
    { id: 'd2', name: 'Damaged Two', bills: [null, { month: '2026-12', dueAmount: 500, payments: 'x' }] },
  ] };
  const result = buildSmartDuesRecovery(state, ref);
  assert.ok(result.groups.flatMap(g => g.customers).some(r => r.customerId === 'h1'));
  assert.equal(buildSmartDuesRecovery({}, ref).totalCustomers, 0);
  assert.equal(buildSmartDuesRecovery(null, ref).totalCustomers, 0);
});

test('Due language re-render, pill i18n labels, empty states', () => {
  assert.match(app, /refreshOwnerCenter\(\); \/\/ Batch7 Due/);
  assert.match(ownerUi, /recovery_pill_all/);
  assert.match(ownerUi, /due_empty_all_clear/);
  assert.match(ownerUi, /due_empty_search/);
  assert.doesNotMatch(ownerUi, /dataset\.baseLabel/);
  for (const key of ['due_empty_all_clear', 'recovery_pill_waada', 'dash_cash_oldest', 'dash_dues_bridge_head', 'cust_export_empty']) {
    assert.equal((lang.match(new RegExp(`${key}:`, 'g')) || []).length, 2, key);
  }
});

test('Customers export append columns, order preserved, no passwords', () => {
  const cust = { id: 'f1', customerNumber: 7, name: 'Ali Fake', nameUrdu: 'علی', phone: '03001112222',
    whatsappPhone: '03009998888', alternatePhone: '03415556666', fatherOrReferenceName: 'Father Fake',
    connectionDate: '2025-01-15', mohalla: 'Bani', packageSpeed: '5 Mbps', monthlySellingAmount: 1500,
    serviceStatus: 'active', pppoePassword: 'secret-fake', wifiPassword: 'secret-fake-2',
    bills: [bill('2026-11', 1000), bill('2026-12', 1000, [{ id: 'p1', date: '2026-12-03', amount: 1000, method: 'cash' }])],
    manualBaqaya: [{ id: 'm1', amount: 300, date: '2026-11-01' }] };
  const csv = generateCustomerRosterCsv([cust], { billingMonth: '2026-12' });
  const [header, row] = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.ok(header.startsWith('"Customer #","Customer Name","Phone"'));
  assert.match(header, /"Outstanding Total \(PKR\)","Manual Baqaya \(PKR\)","Receipts Count","Archived","Archived Date","Disconnect Reason"$/); // Batch8 append
  assert.match(row, /"علی","03009998888","03415556666","Father Fake","2025-01-15"/);
  assert.doesNotMatch(csv, /secret-fake/);
});

test('Customers export guards in handler', () => {
  assert.match(app, /cust_export_empty/);
  assert.match(app, /cust_export_failed/);
  assert.match(app, /_filtered/);
  assert.match(app, /aria-busy/);
});

test('Dashboard dues bridge exact partition', () => {
  const state = { customers: [
    { id: 'a', customerNumber: 1, name: 'A Fake', monthlySellingAmount: 1000, bills: [bill('2026-12', 1000)] },
    { id: 'b', customerNumber: 2, name: 'B Fake', isFreeConnection: true, monthlySellingAmount: 500, bills: [bill('2026-12', 500)] },
    { id: 'c', customerNumber: 3, name: 'C Fake', monthlySellingAmount: 1200, bills: [bill('2026-11', 1200, [{ id: 'p1', date: '2026-11-03', amount: 1200, method: 'cash' }])] },
    { id: 'd', customerNumber: 4, name: 'D Fake', monthlySellingAmount: 100.5, bills: [bill('2026-12', 100.5)] },
  ] };
  const bridge = calculateDuesBridge(state, ref);
  assert.equal(bridge.kpiCents, 160050);
  assert.equal(bridge.freeCents, 50000);
  assert.equal(bridge.missingCents, 120000);
  assert.equal(bridge.listCents, 230100);
  assert.equal(bridge.listCents, bridge.kpiCents - bridge.freeCents + bridge.missingCents + bridge.roundingCents);
});

test('Dashboard cash oldest date and age', () => {
  const state = { customers: [{ id: 'a', name: 'A Fake', bills: [
    bill('2026-12', 2000, [
      { id: 'p1', date: '2026-12-20', amount: 700, method: 'cash' },
      { id: 'p2', date: '2026-12-26', amount: 300, method: 'cash' },
      { id: 'p3', date: '2026-12-19', amount: 900, method: 'easypaisa' },
    ])] }] };
  const summary = calculateCashInHand(state, ref, null);
  assert.equal(summary.oldestDate, '2026-12-20');
  assert.equal(summary.oldestAgeDays, 6);
  assert.equal(summary.count, 2);
});

test('Dashboard dues KPI guard never hides a real total', () => {
  assert.match(app, /kpiCountUp\(kpiDuesEl, totals\.totalDue/); // count-up asal total par land karta hai
  assert.match(app, /calculateDuesBridge\(state, referenceDate\)/);
});
