// Batch22 Due List (Chief, 2026-12-29):
// 1) Installation baqaya Due mein labelled alag line — install-only
//    customer list mein, wasooli connectionFeeCollected se, bill
//    payment mein kabhi nahi, unknown collected andazay se nahi.
// 2) Future bill alag "agla mahina" hissa — score/tag/floor sirf
//    due bills, draft future alag satar due date ke saath.
// 3) Bill Reminder default = card total (charges map samait),
//    rounding nahi, breakdown tasaveer par naam se.
// 4) Duplicate mahina canonical dedupe (2026-1 shakl bhi).
// Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSmartDuesRecovery, recoveryHealthTag } from '../owner-insights.js';
import {
  recoveryChargesByCustomer, recoveryDraftDetails, recoveryReminderBreakdown
} from '../owner-ui.js';
import { createWhatsAppFollowupDraft } from '../profile-ui.js';
import { duesBreakdown, applyInstallationPendingEdit } from '../dashboard-install-pending.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import { qc2PriorityByCustomerId } from '../qc2-priority.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import { addSpeedBoost } from '../speed-addon.js';
import {
  billReminderDueAmount, billReminderDueBreakdown, billReminderBreakdownLines,
  buildBillReminderModel, computeBillReminderLayout, computeBillReminderLayoutForStyle,
  BUILTIN_BILL_REMINDER_STYLES
} from '../bill-reminder.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);
const rowOf = (r, id) => rowsOf(r).find((row) => row.customerId === id);

let n = 0;
const bill = (month, dueAmount, payments = [], extra = {}) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  dueDate: `${month.length === 7 ? month : '2026-01'}-05`, ...extra
});
const cust = (id, extra = {}) => ({
  id, customerNumber: 1, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills: [], manualBaqaya: [], ...extra
});

// ---------- 1) Installation baqaya ----------
test('B22 Due1: install-only customer list mein, card=draft=summary=Dashboard kul', () => {
  const state = {
    customers: [
      cust('install-only', { connectionFee: 20000, connectionFeeCollected: 5000 }),
      cust('bill-and-install', {
        connectionFee: 10000, connectionFeeCollected: 4000,
        bills: [bill('2026-12', 2000)]
      }),
      cust('unknown', {
        connectionFee: 15000, connectionFeeCollected: null,
        bills: [bill('2026-12', 2000)]
      }),
      cust('unknown-only', { connectionFee: 15000, connectionFeeCollected: null }),
      cust('clear', { connectionFee: 8000, connectionFeeCollected: 8000 })
    ],
    monthlyClosings: []
  };
  const result = buildSmartDuesRecovery(state, REF, null, new Map());
  const only = rowOf(result, 'install-only');
  assert.ok(only, 'install-only row lists');
  assert.equal(only.outstanding, 15000);
  assert.equal(only.installationPendingCents, 1500000);
  assert.equal(only.openBillCount, 0);
  assert.equal(only.healthTag.key, 'due_health_installation');
  assert.equal(only.reasonItems[0].key, 'due_reason_installation');
  // Unknown collected: andaza nahi — kul mein 0, naam se note.
  const unknown = rowOf(result, 'unknown');
  assert.equal(unknown.outstanding, 2000);
  assert.equal(unknown.installationPendingCents, 0);
  assert.equal(unknown.installationStatus, 'unknown');
  assert.ok(unknown.reasonItems.some((item) => item.key === 'due_reason_install_unknown'));
  assert.equal(rowOf(result, 'unknown-only'), undefined);
  assert.equal(rowOf(result, 'clear'), undefined);
  // Summary hisay: arrears + current + next + installation = kul.
  assert.equal(result.totalRecoverable, 15000 + 8000 + 2000);
  assert.equal(result.totalInstallation, 21000);
  assert.equal(result.totalInstallationUnknownCount, 1);
  assert.equal(
    result.totalArrearsCents + result.totalCurrentMonthCents
      + result.totalNextMonthCents + result.totalInstallationCents,
    Math.round(result.totalRecoverable * 100));
  // Dashboard kul se milan, exact.
  const dashboard = duesBreakdown(state, REF);
  assert.equal(dashboard.grandTotalCents, Math.round(result.totalRecoverable * 100));
  assert.equal(dashboard.installationPendingCents, result.totalInstallationCents);
  // Draft: installation apni satar, kul card ke barabar.
  const both = rowOf(result, 'bill-and-install');
  assert.equal(both.outstanding, 8000);
  const draft = createWhatsAppFollowupDraft(
    '03001234567', { name: 'Pattern bill-and-install' },
    recoveryDraftDetails(both, null, REF), 'friendly');
  assert.match(draft.message, /Bill dues: PKR 2,000/);
  assert.match(draft.message, /Installation baqaya: PKR 6,000/);
  assert.match(draft.message, /Total payable: PKR 8,000/);
});

test('B22 Due1: wasooli connectionFeeCollected update se, bill payment mein nahi', () => {
  const customers = [cust('install-only', {
    connectionFee: 20000, connectionFeeCollected: 5000,
    bills: [bill('2026-12', 2000, [{ id: 'p1', amount: 500, date: '2026-12-10', method: 'Cash' }])]
  })];
  const billsBefore = structuredClone(customers[0].bills);
  // Card editor wala raasta: collected = purana + wasool rakam.
  const result = applyInstallationPendingEdit(customers, 'install-only', { paid: '12000' });
  assert.equal(result.ok, true);
  assert.deepEqual([result.fee, result.collected, result.pending], [20000, 12000, 8000]);
  assert.deepEqual(result.customers[0].bills, billsBefore);
  assert.equal(customers[0].connectionFeeCollected, 5000);
  // Zyada wasooli refuse, kuch nahi badalta.
  const over = applyInstallationPendingEdit(customers, 'install-only', { paid: '21000' });
  assert.equal(over.ok, false);
  assert.equal(over.customers, customers);
  // Card wiring pins: editor + handler, bill payment writer nahi.
  const ownerUi = read('owner-ui.js');
  assert.match(ownerUi, /data-recovery-install-collect/);
  assert.match(ownerUi, /applyInstallationPendingEdit\(getState\(\)\.customers/);
  assert.match(ownerUi, /connectionFeeCollected:result\.collected/);
  assert.match(ownerUi, /due_install_line/);
  assert.match(ownerUi, /due_summary_install_all/);
});

// ---------- 2) Future bill ----------
test('B22 Due2: future alag hissa — score/tag/floor sirf due bills, QC tiers saath', () => {
  const state = {
    customers: [
      cust('future', { bills: [bill('2026-12', 2000), bill('2027-01', 2000)] }),
      cust('future-only', { bills: [bill('2027-01', 2000)] }),
      cust('two-due', { bills: [bill('2026-11', 2000), bill('2026-12', 2000), bill('2027-01', 2000)] })
    ]
  };
  const result = buildSmartDuesRecovery(state, REF, null, new Map());
  const future = rowOf(result, 'future');
  assert.equal(future.outstanding, 4000); // kul mein hai
  assert.equal(future.dueBillDuesCents, 200000);
  assert.equal(future.futureBillCents, 200000);
  assert.equal(future.futureMonth, '2027-01');
  assert.equal(future.futureDueDate, '2027-01-05');
  assert.equal(future.openBillCount, 1);
  assert.equal(future.healthTag.tag, '1st Month Due');
  assert.equal(future.highPriorityFloor, false);
  assert.notEqual(future.group, 'High Priority');
  assert.equal(future.currentMonthCents, 200000);
  assert.ok(future.reasonItems.some((item) => item.key === 'due_reason_next_month'));
  const only = rowOf(result, 'future-only');
  assert.ok(only, 'future-only row lists');
  assert.equal(only.healthTag.key, 'due_health_next_month');
  assert.equal(only.highPriorityFloor, false);
  // Do asal due bills ab bhi floor karte hain — regression nahi.
  const twoDue = rowOf(result, 'two-due');
  assert.equal(twoDue.openBillCount, 2);
  assert.equal(twoDue.healthTag.tag, '2 Months Unpaid');
  assert.equal(twoDue.highPriorityFloor, true);
  assert.equal(twoDue.group, 'High Priority');
  // Summary: next month apna hisa, kul milta hai.
  assert.equal(result.totalNextMonth, 6000);
  assert.equal(
    result.totalArrearsCents + result.totalCurrentMonthCents
      + result.totalNextMonthCents + result.totalInstallationCents,
    Math.round(result.totalRecoverable * 100));
  // QC priority tiers isi scorer se: future High nahi banta.
  const tiers = qc2PriorityByCustomerId(result);
  assert.notEqual(tiers.get('future')?.group, 'High Priority');
  assert.equal(tiers.get('two-due')?.group, 'High Priority');
});

test('B22 Due2: draft future alag satar due date ke saath, maang sirf due-now', () => {
  const state = { customers: [cust('future', { bills: [bill('2026-12', 2000), bill('2027-01', 2000)] })] };
  const row = rowOf(buildSmartDuesRecovery(state, REF, null, new Map()), 'future');
  for (const template of ['friendly', 'overdue', 'final']) {
    const draft = createWhatsAppFollowupDraft(
      '03001234567', { name: 'Pattern future' },
      recoveryDraftDetails(row, null, REF), template);
    assert.match(draft.message, /Balance due now: PKR 2,000/, template);
    assert.match(draft.message, /Bill dues due now: PKR 2,000/, template);
    assert.match(draft.message, /Next month bill \(January 2027\): PKR 2,000 — due .*2027, not due yet/, template);
    assert.match(draft.message, /Total payable: PKR 4,000/, template);
    assert.ok(!draft.message.includes('Outstanding balance: PKR 4,000'), template);
  }
});

// ---------- 3) Bill Reminder charges ----------
function chargesFixture() {
  let state = {
    customers: [cust('charges', {
      bills: [bill('2026-12', 2000.50)],
      manualBaqaya: [{ id: 'MBQ-1', amount: 100.25, date: '2026-11-01', createdAt: '2026-11-01T00:00:00.000Z' }],
      connectionFee: 10000, connectionFeeCollected: 9000
    })]
  };
  state = addSpeedBoost(state, 'charges', {
    boostMbps: 15, durationDays: 10, addonFeePKR: 300.25, startDate: '2026-12-20'
  }).state;
  const created = createTicket({
    customerId: 'charges', customerName: 'Pattern charges',
    faultPreset: 'Fiber Cut / Splice Loss', technician: 'Pattern Tech'
  }, []);
  const tickets = resolveTicket([created], created.id, {
    materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500.75 }],
    billingType: 'billed', referenceDate: new Date('2026-12-15T12:00:00+05:00')
  });
  return { state, tickets };
}

test('B22 Due3: card=draft=reminder default, charges map samait, rounding nahi', () => {
  const { state, tickets } = chargesFixture();
  const charges = recoveryChargesByCustomer(state, tickets, REF);
  const result = buildSmartDuesRecovery(state, REF, null, charges);
  const row = rowOf(result, 'charges');
  // 2000.50 bill + 100.25 manual + 500.75 ticket + 300.25 boost
  // + 1000 installation = 3901.75 exact.
  assert.equal(row.outstanding, 3901.75);
  assert.equal(row.ticketCharges, 500.75);
  assert.equal(row.boostCharges, 300.25);
  const draft = createWhatsAppFollowupDraft(
    '03001234567', { name: 'Pattern charges' },
    recoveryDraftDetails(row, null, REF), 'friendly');
  assert.match(draft.message, /Ticket charges pending: PKR 500\.75/);
  assert.match(draft.message, /Boost charges pending: PKR 300\.25/);
  assert.match(draft.message, /Installation baqaya: PKR 1,000/);
  assert.match(draft.message, /Total payable: PKR 3,901\.75/);
  // Reminder default wohi scorer row, charges map ke saath.
  const breakdown = recoveryReminderBreakdown(state, 'charges', tickets, REF);
  assert.equal(breakdown.total, row.outstanding);
  const customer = state.customers[0];
  const deps = { dueBreakdown: () => breakdown };
  assert.equal(billReminderDueAmount(state, customer, '2026-12', deps), 3901.75);
  assert.equal(billReminderDueBreakdown(state, customer, '2026-12', deps).total, 3901.75);
  // Purana dueAmount raasta bhi ab round nahi karta.
  assert.equal(
    billReminderDueAmount(state, customer, '2026-12', { dueAmount: () => 3901.75 }),
    3901.75);
  // Breakdown tasaveer par naam se — Classic aur styled dono.
  const lines = billReminderBreakdownLines(breakdown, breakdown.total);
  assert.ok(lines.some((line) => line.startsWith('Ticket charges')), lines.join('|'));
  assert.ok(lines.some((line) => line.startsWith('Boost charges')), lines.join('|'));
  assert.ok(lines.some((line) => line.startsWith('Installation baqaya')), lines.join('|'));
  assert.ok(lines.some((line) => line.startsWith('Manual baqaya')), lines.join('|'));
  const model = buildBillReminderModel(customer, {
    month: '2026-12', amount: breakdown.total, breakdown, today: REF
  });
  assert.deepEqual(model.breakdownLines, lines);
  const classicTexts = computeBillReminderLayout(model).commands
    .filter((c) => c.type === 'text').map((c) => c.text);
  for (const line of lines) assert.ok(classicTexts.includes(line), line);
  const styled = BUILTIN_BILL_REMINDER_STYLES.find((style) => style.id !== 'classic');
  const styledTexts = computeBillReminderLayoutForStyle(model, styled).commands
    .filter((c) => c.type === 'text').map((c) => c.text);
  for (const line of lines) assert.ok(styledTexts.includes(line), line);
  // Pencil-edited amount par purana breakdown nahi chipakta.
  assert.deepEqual(billReminderBreakdownLines(breakdown, 3000), []);
  const edited = buildBillReminderModel(customer, {
    month: '2026-12', amount: 3000, breakdown, today: REF
  });
  assert.deepEqual(edited.breakdownLines, []);
  // App wiring pin: dueBreakdown charges map wala raasta.
  const app = read('app.js');
  assert.match(app, /dueBreakdown: \(ledger, customer\) =>\s*recoveryReminderBreakdown\(ledger, customer\.id, loadTickets\(\), new Date\(\)\)/);
});

// ---------- 4) Duplicate mahina ----------
test('B22 Due4: duplicate mahina dugna nahi — Due=profile, 2026-1 shakl bhi', () => {
  const dup = cust('dup', {
    bills: [
      bill('2026-12', 2000), bill('2026-12', 2000),
      bill('2026-1', 1000, [], { dueDate: '2026-01-05' }),
      bill('2026-01', 1000)
    ]
  });
  const state = { customers: [dup] };
  const result = buildSmartDuesRecovery(state, REF, null, new Map());
  const row = rowOf(result, 'dup');
  assert.equal(row.outstanding, 3000);
  assert.equal(row.openBillCount, 2);
  assert.equal(row.healthTag.tag, '2 Months Unpaid');
  assert.equal(totalOutstandingFigures(dup).total, 3000);
  assert.equal(row.outstanding, totalOutstandingFigures(dup).total);
  // QC tiers isi row se — kul aur group dono dedupe shuda.
  const tiers = qc2PriorityByCustomerId(result);
  assert.equal(tiers.get('dup')?.group, row.group);
  // Ulti tartib (2026-01 pehle, phir 2026-1) bhi ek hi dafa.
  const reversed = cust('dup2', {
    bills: [bill('2026-01', 1000), bill('2026-1', 1000, [], { dueDate: '2026-01-05' })]
  });
  const row2 = rowOf(buildSmartDuesRecovery({ customers: [reversed] }, REF, null, new Map()), 'dup2');
  assert.equal(row2.outstanding, 1000);
  assert.equal(row2.openBillCount, 1);
  // Impossible month bill nahi banta.
  const bad = cust('bad', { bills: [bill('2026-13', 1000, [], { dueDate: '2026-12-05' })] });
  assert.equal(rowOf(buildSmartDuesRecovery({ customers: [bad] }, REF, null, new Map()), 'bad'), undefined);
});

// ---------- i18n + hard lines ----------
test('B22 Due: nayi i18n keys EN+UR dono, hard lines achhootay', () => {
  const keys = [
    'due_showing_next', 'due_showing_install', 'due_summary_next_all',
    'due_summary_install_all', 'due_summary_install_unknown',
    'due_install_line', 'due_install_unknown', 'due_next_month_line',
    'due_install_collect', 'due_install_collect_aria', 'due_install_amount_aria',
    'due_install_collected_toast', 'due_install_collect_error', 'due_install_collect_over',
    'due_health_installation', 'due_health_next_month',
    'due_reason_installation', 'due_reason_install_unknown', 'due_reason_next_month'
  ];
  for (const key of keys) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  // Tag helper seedha bhi sahi naam deta hai.
  assert.equal(recoveryHealthTag({ openBillCount: 0, installationPendingCents: 100 }).key,
    'due_health_installation');
  assert.equal(recoveryHealthTag({ openBillCount: 0, futureBillCents: 100 }).key,
    'due_health_next_month');
});
