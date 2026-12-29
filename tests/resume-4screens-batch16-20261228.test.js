// Batch16 (2026-12-28): QC voice charges, Due Charges pill,
// Customers preview first-paint honesty, Dashboard naap snapshot.
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { voiceSaveDecision } from '../voice-parse.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-28T12:00:00+05:00');
const paidBill = { month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [{ id: 'p1', date: '2026-12-04', amount: 2000 }] };

function qcState() {
  return { customers: [
    { id: 'fake-charges', customerNumber: 101, name: 'Fake Charges', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-bill-charges', customerNumber: 102, name: 'Fake Bill Charges', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-25', payments: [] }] },
    { id: 'fake-free', customerNumber: 103, name: 'Fake Free', isFreeConnection: true, packageSpeed: '5 Mbps', mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-arch', customerNumber: 104, name: 'Fake Arch', archived: true, packageSpeed: '5 Mbps', mohalla: 'Mohalla A', bills: [paidBill] },
  ] };
}
const qcCharges = () => new Map([
  ['fake-charges', { ticketCents: 200000, boostCents: 50000, arrearsCents: 250000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-bill-charges', { ticketCents: 50000, boostCents: 0, arrearsCents: 50000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-free', { ticketCents: 90000, boostCents: 0, arrearsCents: 90000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-arch', { ticketCents: 90000, boostCents: 0, arrearsCents: 90000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
]);
// The exact roster shape qcVoiceRoster builds from pool entries.
const voiceRoster = (state, map) => getPendingCollectionCustomers(state, '', 'all', ref, map)
  .map((entry) => ({
    id: entry.id, name: entry.name, mohalla: entry.mohalla || '', archived: false,
    totalDuesCents: Math.round((entry.totalDues || 0) * 100),
    chargesCents: Math.round((entry.chargesDue || 0) * 100),
  }));
const parsed = (customerId, amount, extra = {}) => ({
  customerId, amount, amountCents: amount * 100, method: 'Cash',
  nameMatch: 'exact', warnings: [], ...extra,
});
const ctxFor = (roster, id) => ({
  totalDuesCents: roster.find((r) => r.id === id).totalDuesCents,
  openMonths: [], currentMonth: '2026-12', largeCashThresholdCents: 1000000,
});

test('Batch16 QC voice: charges-only roster PKR 2,500, exact cash auto, bakaya boli auto', () => {
  const roster = voiceRoster(qcState(), qcCharges());
  const entry = roster.find((r) => r.id === 'fake-charges');
  assert.equal(entry.totalDuesCents, 250000);
  assert.equal(entry.chargesCents, 250000);
  assert.deepEqual(voiceSaveDecision(parsed('fake-charges', 2500), ctxFor(roster, 'fake-charges')),
    { decision: 'auto', reasons: [] });
  assert.deepEqual(voiceSaveDecision(
    parsed('fake-charges', 2000, { remaining: 500, remainingCents: 50000 }),
    ctxFor(roster, 'fake-charges')), { decision: 'auto', reasons: [] });
  // Bill + charges: full payable spoken no longer exceeds dues.
  const both = roster.find((r) => r.id === 'fake-bill-charges');
  assert.equal(both.totalDuesCents, 250000);
  assert.equal(voiceSaveDecision(parsed('fake-bill-charges', 2500), ctxFor(roster, 'fake-bill-charges')).decision, 'auto');
  // FREE stays 0 through charges; archived never in roster.
  assert.equal(roster.find((r) => r.id === 'fake-free').totalDuesCents, 0);
  assert.ok(!roster.some((r) => r.id === 'fake-arch'));
  // No-map old behaviour byte-identical (Field/Bulk/badge callers).
  const plain = getPendingCollectionCustomers(qcState(), '', 'all', ref);
  assert.equal(plain.find((e) => e.id === 'fake-charges').totalDues, 0);
  assert.ok(!('chargesDue' in plain[0]));
});

test('Batch16 QC voice wiring: both voice call sites pass a fresh charges map', () => {
  const qc = read('nav-quick-collect.js');
  const rosterFn = qc.slice(qc.indexOf('function qcVoiceRoster()'), qc.indexOf('function qcVoiceDues'));
  const duesFn = qc.slice(qc.indexOf('function qcVoiceDues'), qc.indexOf('function qcVoicePrefill'));
  for (const fn of [rosterFn, duesFn]) {
    assert.ok(fn.includes("getPendingCollectionCustomers(state, '', 'all', new Date(), quickCollectChargesByCustomer(state, loadTickets(), new Date()))"));
    assert.ok(fn.includes('chargesCents: Math.round((entry.chargesDue || 0) * 100)'));
  }
  assert.ok(qc.includes('pending ticket/boost'));
});

test('Batch16 Due Charges pill: predicate set, counts overlap honestly, subtotal math', () => {
  const state = { customers: [
    { id: 'fake-only', customerNumber: 201, name: 'Fake Only', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-both', customerNumber: 202, name: 'Fake Both', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 1000, dueDate: '2026-12-25', payments: [] }] },
    { id: 'fake-bill', customerNumber: 203, name: 'Fake Bill', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-25', payments: [] }] },
  ] };
  const charges = new Map([
    ['fake-only', { ticketCents: 50000, boostCents: 0, arrearsCents: 50000, currentCents: 0, oldestChargeDate: '2026-11-01' }],
    ['fake-both', { ticketCents: 80000, boostCents: 0, arrearsCents: 80000, currentCents: 0, oldestChargeDate: '2026-11-01' }],
  ]);
  const rows = buildSmartDuesRecovery(state, ref, null, charges).groups.flatMap((g) => g.customers);
  const pill = rows.filter((r) => r.chargesCents > 0);
  assert.deepEqual(pill.map((r) => r.customerId).sort(), ['fake-both', 'fake-only']);
  // Showing total on the pill is full payable; charges subtotal apart.
  assert.equal(pill.reduce((s, r) => s + r.outstandingCents, 0), 50000 + 180000);
  assert.equal(pill.reduce((s, r) => s + r.chargesCents, 0), 130000);
  // Wiring: predicate in BOTH gates, count in the single pass, label key.
  const due = read('owner-ui.js'), index = read('index.html');
  assert.ok(due.includes("recoveryFilter.priority==='charges'&&!(row.chargesCents>0)"));
  assert.ok(due.includes("recoveryFilter.priority==='charges'?row.chargesCents>0"));
  assert.ok(due.includes('pillCounts={all:0,waada:0,charges:0,installation:0}'));
  assert.ok(due.includes('if(row.chargesCents>0)pillCounts.charges++'));
  assert.ok(due.includes("charges:'recovery_pill_charges'"));
  assert.ok(due.includes("t('due_showing_charges'"));
  assert.ok(index.includes('data-recovery-priority="charges"'));
  assert.equal(TRANSLATIONS.en.recovery_pill_charges, 'Charges');
  assert.equal(TRANSLATIONS.ur.recovery_pill_charges, 'چارجز');
  assert.ok(TRANSLATIONS.en.due_showing_charges.includes('{charges}'));
  assert.ok(TRANSLATIONS.ur.due_showing_charges.includes('{charges}'));
});

test('Batch16 Customers: static honesty, stale mark, retention pre-render, scope', () => {
  const app = read('app.js'), index = read('index.html');
  // Static: buttons disabled, previews hidden — no false 0 paint.
  assert.ok(index.includes('id="exportCustomerRosterCsvBtn" class="secondary-button export-roster-btn" type="button" disabled'));
  assert.ok(index.includes('id="exportArchivedCustomerRosterCsvBtn" class="secondary-button" type="button" disabled'));
  for (const id of ['customerExportPreview', 'archivedCustomerExportPreview']) {
    const tag = index.slice(index.indexOf(`id="${id}"`), index.indexOf('>', index.indexOf(`id="${id}"`)));
    assert.ok(tag.includes('hidden'), id);
  }
  // First sync reveals + clears stale mark.
  assert.ok(app.includes('preview.hidden = false;'));
  assert.ok(app.includes("preview.removeAttribute('aria-busy');"));
  // Debounce stale: helper + both search handlers mark, sync clears.
  assert.ok(app.includes('function markCustomerExportPreviewsStale()'));
  assert.equal((app.match(/markCustomerExportPreviewsStale\(\);/g) || []).length, 2);
  assert.ok(app.includes("preview.setAttribute('aria-busy', 'true')"));
  // Retention pre-render on summary click, toggle handler kept.
  assert.ok(app.includes("archivedPanel.querySelector('summary')?.addEventListener('click', () => { if (!archivedPanel.open) renderRetention(); });"));
  assert.ok(app.includes("archivedPanel.addEventListener('toggle'"));
  // Scope: billing month + search-field NAME, query text never.
  const scope = app.slice(app.indexOf('function customerExportScopeParts'), app.indexOf('function markCustomerExportPreviewsStale'));
  assert.ok(scope.includes("t('cust_billing_month')"));
  assert.ok(scope.includes("t('cust_search_field_label')"));
  assert.ok(!scope.includes('customerQuery') && !scope.includes('customerListQuery'));
});

test('Batch16 Dashboard naap: completed snapshot, never negative, first kept apart', () => {
  const app = read('app.js');
  const start = app.indexOf('function ispPerfMark(name)');
  const end = app.indexOf('function renderDashboard()');
  const src = app.slice(start, end);
  let now = 0;
  const sandbox = { window: {}, performance: { now: () => now, mark: () => {} } };
  vm.createContext(sandbox);
  vm.runInContext(`${src}\nthis.__api = { ispPerfMark, ispPerfCloseRender, ispPerfSummary };`, sandbox);
  const api = sandbox.__api;
  // Render 1: start 1000, kpi-written 1400, secondary-end 1800.
  now = 1000; const s1 = api.ispPerfMark('isp-dashboard-start');
  now = 1400; api.ispPerfMark('isp-dashboard-kpi-written');
  now = 1800; api.ispPerfMark('isp-dashboard-secondary-end');
  api.ispPerfCloseRender(s1);
  let sum = api.ispPerfSummary();
  assert.equal(sum.last.kpiMs, 400);
  assert.equal(sum.last.fullMs, 800);
  assert.equal(sum.first.fullMs, 800);
  // Render 2 five minutes later, mid-render read (health line):
  // Batch15 showed -299200 here; snapshot still shows render 1.
  now = 301000; const s2 = api.ispPerfMark('isp-dashboard-start');
  sum = api.ispPerfSummary();
  assert.equal(sum.last.fullMs, 800);
  assert.ok(sum.last.fullMs >= 0 && sum.last.kpiMs >= 0);
  now = 301300; api.ispPerfMark('isp-dashboard-kpi-written');
  now = 301500; api.ispPerfMark('isp-dashboard-secondary-end');
  api.ispPerfCloseRender(s2);
  sum = api.ispPerfSummary();
  assert.equal(sum.last.kpiMs, 300);
  assert.equal(sum.last.fullMs, 500);
  assert.equal(sum.first.fullMs, 800); // first never overwritten
  assert.notEqual(sum.first.completedAt, sum.last.completedAt);
  // Damaged snapshot values read null, never negative.
  sandbox.window.__ispPerfLast = { kpiMs: -5, fullMs: NaN };
  assert.equal(api.ispPerfSummary().last, null);
  // Health line wiring + labels EN/UR.
  assert.ok(app.includes("t('dash_perf_render', null, { kpi: perf.last.kpiMs"));
  assert.ok(app.includes("t('dash_perf_first'"));
  assert.ok(TRANSLATIONS.en.dash_perf_render.includes('{kpi}') && TRANSLATIONS.en.dash_perf_render.includes('{full}'));
  assert.ok(TRANSLATIONS.ur.dash_perf_render.includes('{kpi}') && TRANSLATIONS.ur.dash_perf_first.includes('{full}'));
});

test('Batch16 i18n parity + hard lines untouched', () => {
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
  for (const k of ['recovery_pill_charges', 'due_showing_charges', 'dash_perf_first']) {
    assert.ok(TRANSLATIONS.en[k] && TRANSLATIONS.ur[k], k);
  }
});
