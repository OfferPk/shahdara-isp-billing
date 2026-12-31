// Batch14 (2026-12-28): Due charges-only visibility + memo
// fingerprint, Customers Expand reset + export secret defense,
// QC draft language lines + chip draft save, Dashboard boot seed
// defer + perf marks + single side-store loads. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSmartDuesRecovery, recoveryHealthTag } from '../owner-insights.js';
import { recoveryChargesByCustomer } from '../owner-ui.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import { addSpeedBoost } from '../speed-addon.js';
import { generateCsvContent, generateCustomerRosterCsv, isSecretCsvHeader } from '../form-validation.js';
import { retentionYearCsv } from '../roster-scale.js';
import { TRANSLATIONS } from '../nav-language.js';
const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-28T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap(g => g.customers);

function fixture() {
  let customers = [
    { id: 'fake-ticket', customerNumber: 1, name: 'Fake Ticket', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [{ id: 'p1', date: '2026-12-04', amount: 2000 }] }] },
    { id: 'fake-boost', customerNumber: 2, name: 'Fake Boost', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [] },
    { id: 'fake-both', customerNumber: 3, name: 'Fake Both', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla B', bills: [{ month: '2026-12', dueAmount: 1000, dueDate: '2026-12-05', payments: [] }] },
    { id: 'fake-arch', customerNumber: 4, name: 'Fake Arch', monthlySellingAmount: 2000, packageSpeed: '5 Mbps', bills: [] },
    { id: 'fake-free', customerNumber: 5, name: 'Fake Free', isFreeConnection: true, packageSpeed: '5 Mbps', bills: [] },
  ];
  let state = { customers };
  state = addSpeedBoost(state, 'fake-boost', { boostMbps: 15, durationDays: 10, addonFeePKR: 300, startDate: '2026-12-20' }).state;
  state = addSpeedBoost(state, 'fake-both', { boostMbps: 15, durationDays: 10, addonFeePKR: 300, startDate: '2026-11-20' }).state;
  state = addSpeedBoost(state, 'fake-arch', { boostMbps: 15, durationDays: 10, addonFeePKR: 300, startDate: '2026-12-20' }).state;
  state = { ...state, customers: state.customers.map(c => c.id === 'fake-arch' ? { ...c, archived: true } : c) };
  const created = createTicket({ customerId: 'fake-ticket', customerName: 'Fake Ticket', faultPreset: 'Fiber Cut / Splice Loss', technician: 'Fake Tech' }, []);
  const created2 = createTicket({ customerId: 'fake-both', customerName: 'Fake Both', faultPreset: 'Fiber Cut / Splice Loss', technician: 'Fake Tech' }, [created]);
  let tickets = resolveTicket([created, created2], created.id, { materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }], billingType: 'billed', referenceDate: new Date('2026-12-10T12:00:00+05:00') });
  tickets = resolveTicket(tickets, created2.id, { materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }], billingType: 'billed', referenceDate: new Date('2026-11-10T12:00:00+05:00') });
  return { state, tickets };
}

test('Batch14 Due charges-only rows list, totals include charges, archived/FREE hidden', () => {
  const { state, tickets } = fixture();
  const charges = recoveryChargesByCustomer(state, tickets, ref);
  const result = buildSmartDuesRecovery(state, ref, null, charges);
  const rows = rowsOf(result);
  const ticket = rows.find(r => r.customerId === 'fake-ticket');
  assert.ok(ticket, 'ticket-only row');
  assert.equal(ticket.openBillCount, 0);
  assert.equal(ticket.ticketChargesCents, 50000);
  assert.equal(ticket.outstandingCents, 50000);
  assert.equal(ticket.currentMonthCents, 50000);
  assert.equal(ticket.healthTag.key, 'due_health_charges');
  assert.equal(ticket.reasonItems[0].key, 'due_reason_charges');
  const boost = rows.find(r => r.customerId === 'fake-boost');
  assert.ok(boost, 'boost-only row');
  assert.equal(boost.boostChargesCents, 30000);
  assert.equal(boost.outstanding, 300);
  const both = rows.find(r => r.customerId === 'fake-both');
  assert.equal(both.outstandingCents, 100000 + 50000 + 30000);
  assert.equal(both.arrearsCents, 80000);
  assert.equal(both.currentMonthCents, 100000);
  assert.ok(!rows.some(r => r.customerId === 'fake-arch'));
  assert.ok(!rows.some(r => r.customerId === 'fake-free'));
  assert.equal(result.totalCustomers, 3);
  assert.equal(result.totalRecoverable, 500 + 300 + 1800);
  assert.equal(result.totalArrearsCents + result.totalCurrentMonthCents, 260000);
  // Without the charges map the old behaviour is byte-identical:
  // charges-only customers stay hidden for QC/Field callers.
  const plain = buildSmartDuesRecovery(state, ref);
  assert.equal(plain.totalCustomers, 1);
});

test('Batch14 Due memo fingerprint: same figures hit, paid charge recomputes', () => {
  const { state, tickets } = fixture();
  const a = buildSmartDuesRecovery(state, ref, null, recoveryChargesByCustomer(state, tickets, ref));
  const b = buildSmartDuesRecovery(state, ref, null, recoveryChargesByCustomer(state, tickets, ref));
  assert.equal(a, b);
  const paid = tickets.map(t => ({ ...t, chargePaid: true }));
  const c = buildSmartDuesRecovery(state, ref, null, recoveryChargesByCustomer(state, paid, ref));
  assert.notEqual(a, c);
  assert.ok(!rowsOf(c).some(r => r.customerId === 'fake-ticket'));
  // Damaged charges entries read as zero, never throw.
  const damaged = new Map([['fake-boost', { ticketCents: 'junk', boostCents: -5, arrearsCents: NaN }]]);
  assert.doesNotThrow(() => buildSmartDuesRecovery(state, ref, null, damaged));
  assert.equal(recoveryHealthTag({ openBillCount: 0, chargesCents: 100, manualBaqayaCents: 0 }).key, 'due_health_charges');
  assert.equal(recoveryHealthTag({ openBillCount: 0, chargesCents: 0, manualBaqayaCents: 100 }).key, 'due_health_manual');
});

test('Batch14 Customers generic CSV drops secret columns, keeps pass verdicts', () => {
  for (const h of ['pppoePassword', 'wifiPassword', 'routerAdminPassword', 'routerPassword', 'admin-passwd', 'wifiPwd', 'encryptedBackupPassphrase', 'Wi-Fi Password', 'پاس ورڈ']) {
    assert.equal(isSecretCsvHeader(h), true, h);
  }
  for (const h of ['Conditional Pass', 'passStatus', 'passenger', 'Name', 'Phone']) {
    assert.equal(isSecretCsvHeader(h), false, h);
  }
  const csv = generateCsvContent(
    [{ key: 'name', label: 'Name' }, { key: 'pppoePassword', label: 'PPPoE' }, { key: 'field1', label: 'Wi-Fi Password' }, { key: 'verdict', label: 'Conditional Pass' }],
    [{ name: 'Fake One', pppoePassword: 'FAKE-PPPOE-SECRET', field1: 'FAKE-WIFI-SECRET', verdict: 'Pass' }],
  );
  assert.doesNotMatch(csv, /SECRET/);
  assert.match(csv, /Name,Conditional Pass/);
  assert.match(csv, /Fake One,Pass/);
  const arrayCsv = generateCsvContent(['name', 'router_admin_password', 'area'], [['Fake One', 'FAKE-ROUTER-SECRET', 'Mohalla A']]);
  assert.doesNotMatch(arrayCsv, /SECRET/);
  assert.match(arrayCsv, /Fake One,Mohalla A/);
  assert.equal(generateCsvContent(['password'], [{ password: 'FAKE-SECRET' }]), '');
});

test('Batch14 Customers roster/archived/retention exports carry no secret sentinel', () => {
  const customer = {
    id: '9', customerNumber: 9, name: 'Fake Nine', mohalla: 'Mohalla A', bills: [],
    pppoePassword: 'FAKE-PPPOE-SECRET', wifiPassword: 'FAKE-WIFI-SECRET',
    routerAdminPassword: 'FAKE-ROUTER-SECRET', routerPassword: 'FAKE-VARIANT-SECRET',
    adminPassword: 'FAKE-ADMIN-SECRET', password: 'FAKE-PLAIN-SECRET',
    disconnectNote: 'FAKE-NOTE-SECRET',
  };
  const roster = generateCustomerRosterCsv([customer], { billingMonth: '2026-12', note: 'Note: 1' });
  assert.doesNotMatch(roster, /SECRET/);
  assert.doesNotMatch(roster.split('\r\n')[1].toLowerCase(), /password/);
  const archived = generateCustomerRosterCsv([{ ...customer, archived: true, archivedAt: '2026-12-01' }], { billingMonth: '2026-12' });
  assert.doesNotMatch(archived, /SECRET/);
  const retention = retentionYearCsv([{ ...customer, bills: [{ month: '2026-01', dueAmount: 1000, payments: [] }] }], '2026');
  assert.doesNotMatch(retention, /SECRET/);
});

test('Batch14 wiring pins + i18n parity', () => {
  const app = read('app.js'), qc = read('nav-quick-collect.js'), due = read('owner-ui.js');
  // Customers Expand single sync, Cards branch resets
  assert.ok(app.includes('function syncCustomerTableExpandBtn(isExpanded)'));
  assert.ok(app.includes("label.setAttribute('data-i18n', key)"));
  assert.ok(app.includes("'cust_restore_title'"));
  assert.ok((app.match(/syncCustomerTableExpandBtn\(false\)/g) || []).length >= 2);
  // Due: one snapshot, no double-count
  assert.ok(due.includes('recoveryChargesByCustomer(state,loadTickets(),referenceDate)'));
  assert.ok(!due.includes('row.outstanding+charges.total'));
  assert.ok(!due.includes('customerRow.outstanding+charges.total'));
  // QC language lines + chip draft saves + non-manual re-detect
  assert.ok(qc.includes("document.addEventListener('shahdara:language-change', refreshQcLanguageLines)"));
  assert.ok(qc.includes('renderAutoMonthLine();\n    renderBillMonthLine();'));
  assert.ok((qc.match(/saveQuickCollectDraft\(\);/g) || []).length >= 5);
  assert.ok(qc.includes('f.autoMonth && f.autoMonthManual'));
  assert.ok(qc.includes("t('qc_advance_credit_for'"));
  // Dashboard seed defer + marks + single loads, no cold-load claim
  assert.ok(app.includes('runBootIdCounterSeed'));
  assert.ok(app.includes("ispPerfMark('isp-dashboard-kpi')"));
  assert.ok(app.includes('dashboardComplaintsOnce'));
  assert.ok(app.includes('shopSettlementsOnce'));
  for (const k of ['due_health_charges', 'due_reason_charges', 'qc_advance_credit_for']) {
    assert.ok(TRANSLATIONS.en[k] && TRANSLATIONS.ur[k], k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6350 /* batch24 +36 keys */); // Batch19 +3 keys
});
