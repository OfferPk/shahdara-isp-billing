// Dues List JS batch: reminder log + promise delivery check +
// late-fee policy hardening. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeReminder, normalizeReminderList, recordReminder,
  remindersForCustomer, remindersForBill, remindersForChannel, reminderCsv,
} from '../reminder-log.js';
import {
  recordPromiseDeliveryCheck, addPromiseDeliveryCheckNote,
  normalizePromiseDeliveryCheckList, checksForCustomer,
  promiseDeliveryCheckCustomers, promiseDeliveryCheckCsv,
} from '../promise-delivery-check.js';
import {
  normalizeLateFeePolicy, normalizeLateFeePolicyList, policyForDate,
  lateFeeForBill, lateFeePolicyCsv,
} from '../late-fee-policy.js';

const rem = (o = {}) => ({ id: 'PR-1', customerId: 'C-1', billId: 'C-1 · 2026-11', date: '2026-11-03', channel: 'whatsapp', draftRef: 'DUE', ...o });
const pdc = (o = {}) => ({ id: 'PD-1', promiseRef: 'P-101', customer: 'Fake Customer', promiseDate: '2026-11-01', promised: 'Visit Friday', delivered: 'Visited Friday', deliveredDate: '2026-11-07', outcome: 'met', note: 'Happy.', ...o });
const pol = (o = {}) => ({ id: 'POL-1', name: 'Standard late fee', graceDays: 5, feeCents: 10000, basis: 'PKR 100 per overdue bill', maximumFeeCents: 50000, appliesToPackages: [], effectiveDate: '2026-01-01', ...o });
const bill = (o = {}) => ({ customerId: 'CUST-76', billMonth: '2026-10', dueDate: '2026-10-05', package: 'Home 20 Mbps', ...o });

test('1 channel case and spoken aliases normalise onto the catalogue', () => {
  assert.equal(normalizeReminder(rem({ channel: 'WhatsApp' })).channel, 'whatsapp');
  assert.equal(normalizeReminder(rem({ channel: 'phone call' })).channel, 'phone');
  assert.equal(normalizeReminder(rem({ channel: 'In Person' })).channel, 'in-person');
  assert.equal(normalizeReminder(rem({ channel: 'pigeon' })), null);
});
test('2 duplicate reminder id differing only by case is stored once', () => {
  assert.equal(normalizeReminderList([rem(), rem({ id: 'pr-1', channel: 'sms' })]).length, 1);
  assert.equal(recordReminder([rem()], rem({ id: ' PR-1 ' })).length, 1);
});
test('3 customer filter is exact: C-1 never inherits C-10 reminders', () => {
  assert.deepEqual(remindersForCustomer([rem(), rem({ id: 'PR-9', customerId: 'C-10' })], 'c-1').map((r) => r.id), ['PR-1']);
});
test('4 bill filter is exact, never a substring match', () => {
  assert.deepEqual(remindersForBill([rem(), rem({ id: 'PR-9', billId: 'C-1 · 2026-110' })], 'C-1 · 2026-11').map((r) => r.id), ['PR-1']);
});
test('5 channel filter folds case and aliases; unknown channel is empty', () => {
  assert.deepEqual(remindersForChannel([rem(), rem({ id: 'PR-2', channel: 'phone' })], 'Phone Call').map((r) => r.id), ['PR-2']);
  assert.equal(remindersForChannel([rem()], 'WHATSAPP').length, 1);
  assert.deepEqual(remindersForChannel([rem()], 'pigeon'), []);
});
test('6 reminder CSV neutralises spreadsheet formula cells', () => {
  const csv = reminderCsv([rem({ customerId: '=2+5', draftRef: '@SUM(A1)' })]);
  assert.equal(csv.includes('"=2+5"'), false);
  assert.equal(csv.includes("'=2+5"), true);
});
test('7 outcome separators partly-met / partly_met / double space normalise', () => {
  for (const o of ['partly-met', 'partly_met', 'partly  met']) {
    assert.equal(recordPromiseDeliveryCheck([], pdc({ outcome: o }))[0].outcome, 'partly met');
  }
});
test('8 a delivery dated before the promise is refused', () => {
  assert.deepEqual(recordPromiseDeliveryCheck([], pdc({ deliveredDate: '2026-10-31' })), []);
});
test('9 follow-ups never predate delivery and double-tap notes store once', () => {
  const once = addPromiseDeliveryCheckNote([pdc()], 'PD-1', '2026-11-09', 'Recheck.');
  const twice = addPromiseDeliveryCheckNote(once, 'PD-1', '2026-11-09', 'Recheck.');
  assert.equal(twice[0].followups.length, 1);
  assert.equal(addPromiseDeliveryCheckNote([pdc()], 'PD-1', '2026-11-02', 'Too early.')[0].followups.length, 0);
  assert.equal(normalizePromiseDeliveryCheckList([pdc({ followups: [{ date: '2026-11-02', note: 'Early.' }] })])[0].followups.length, 0);
});
test('10 customer whitespace folds in filter and customer list', () => {
  assert.equal(checksForCustomer([pdc()], 'fake   customer').length, 1);
  assert.equal(promiseDeliveryCheckCustomers([pdc(), pdc({ id: 'PD-2', promiseRef: 'P-102', customer: 'Fake  Customer' })]).length, 1);
});
test('11 promise reference whitespace-collapse duplicate is refused', () => {
  assert.equal(recordPromiseDeliveryCheck([pdc({ promiseRef: 'P 101' })], pdc({ id: 'PD-2', promiseRef: 'p   101' })).length, 1);
});
test('12 promise CSV neutralises spreadsheet formula cells', () => {
  assert.equal(promiseDeliveryCheckCsv([pdc({ note: '=HYPERLINK("x")' })]).includes('"=HYPERLINK'), false);
});
test('13 policyForDate refuses a non-date instead of string-comparing', () => {
  assert.equal(policyForDate([pol()], 'garbage'), null);
  assert.equal(policyForDate([pol()], '2026-02-30'), null);
});
test('14 Urdu-digit fee and grace days parse instead of silently dropping', () => {
  const p = normalizeLateFeePolicy(pol({ feeCents: undefined, feeAmount: '۵۰۰', graceDays: '۵' }));
  assert.equal(p.feeCents, 50000);
  assert.equal(p.graceDays, 5);
});
test('15 numeric or boolean policy identity fields are forged and refused', () => {
  assert.equal(normalizeLateFeePolicy(pol({ id: 123 })), null);
  assert.equal(normalizeLateFeePolicy(pol({ name: true })), null);
  assert.equal(normalizeLateFeePolicy(pol({ basis: 42 })), null);
});
test('16 package-scoped policy never charges an unknown-package bill', () => {
  const r = lateFeeForBill({ policies: [pol({ appliesToPackages: ['Office 50 Mbps'] })], bill: bill({ package: '' }), asOfDate: '2026-10-20' });
  assert.equal(r.applies, false);
});
test('17 extension ending before due date ignored; latest extension wins', () => {
  const early = [{ billMonth: '2026-10', customerId: 'CUST-76', extendedDueDate: '2026-10-01' }];
  assert.equal(lateFeeForBill({ policies: [pol()], bill: bill(), extensions: early, asOfDate: '2026-10-08' }).applies, false);
  const two = [
    { billMonth: '2026-10', customerId: 'CUST-76', extendedDueDate: '2026-10-12' },
    { billMonth: '2026-10', customerId: 'CUST-76', extendedDueDate: '2026-10-25' },
  ];
  assert.equal(lateFeeForBill({ policies: [pol()], bill: bill(), extensions: two, asOfDate: '2026-10-20' }).applies, false);
});
test('18 paid markers true/yes/1 never charged; paid=false string still charged', () => {
  for (const v of ['true', 'yes', 1]) {
    assert.equal(lateFeeForBill({ policies: [pol()], bill: bill({ paid: v }), asOfDate: '2026-10-20' }).applies, false);
  }
  assert.equal(lateFeeForBill({ policies: [pol()], bill: bill({ paid: 'false' }), asOfDate: '2026-10-20' }).applies, true);
});
test('19 duplicate policy id in a list keeps the first, case-folded', () => {
  assert.equal(normalizeLateFeePolicyList([pol(), pol({ name: 'Forged copy', graceDays: 99 })]).length, 1);
  assert.equal(normalizeLateFeePolicyList([pol(), pol({ id: 'pol-1', graceDays: 99 })])[0].graceDays, 5);
});
test('20 late-fee CSV neutralises spreadsheet formula cells', () => {
  const csv = lateFeePolicyCsv([pol({ name: '=2+5' })]);
  assert.equal(csv.includes("'=2+5"), true);
  assert.equal(/(^|[,\n])=2/.test(csv), false);
});
