import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectBillingMonth, BILLING_MONTH_CUTOFF_DAY, latestAdvanceTargetMonth, nextDueMonthAfterAdvance } from '../advance-payment.js';
import { getCustomerPaymentDefaults, executeQuickCollection } from '../nav-quick-collect.js';
import { buildPaymentReceipt } from '../receipt.js';
import { TRANSLATIONS } from '../nav-language.js';
const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const DEC28 = new Date('2026-12-28T12:00:00+05:00');
const fake = (bills) => ({ customers: [{ id: 'c1', customerNumber: 1, name: 'Fake One', phone: '03001234567', mohalla: 'Fake Area', monthlySellingAmount: 2000, bills }] });

test('Chief 2026-12-28 detect: settled 28 Dec counts January advance', () => {
  assert.equal(BILLING_MONTH_CUTOFF_DAY, 28);
  assert.deepEqual(
    detectBillingMonth({ paymentDate: '2026-12-28', earliestUnpaidMonth: null }),
    { month: '2027-01', kind: 'advance', reason: 'month-end', cutoffDay: 28 });
  assert.equal(detectBillingMonth({ paymentDate: '2026-12-27', earliestUnpaidMonth: null }).month, '2027-01');
  assert.equal(detectBillingMonth({ paymentDate: '2026-12-31', earliestUnpaidMonth: null }).reason, 'month-end');
});

test('detect: open current/oldest due settles first even on 28th', () => {
  assert.deepEqual(
    detectBillingMonth({ paymentDate: '2026-12-28', earliestUnpaidMonth: '2026-12' }).month, '2026-12');
  assert.equal(detectBillingMonth({ paymentDate: '2026-12-28', earliestUnpaidMonth: '2026-11' }).reason, 'oldest-due');
  assert.equal(detectBillingMonth({ paymentDate: '2026-12-28', earliestUnpaidMonth: '2027-01' }).reason, 'future-bill');
  assert.equal(detectBillingMonth({ paymentDate: '2026-12-28', earliestUnpaidMonth: null, hasNonBillDues: true }).month, '2026-12');
  assert.equal(detectBillingMonth({ paymentDate: 'bad', earliestUnpaidMonth: 'junk' }, DEC28).month, '2027-01');
});

test('defaults: settled customer detected January, due customer December', () => {
  const settled = fake([{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [{ id: 'p1', date: '2026-12-03', amount: 2000, method: 'Cash' }] }]);
  const d1 = getCustomerPaymentDefaults(settled, 'c1', DEC28);
  assert.equal(d1.detectedBillingMonth.month, '2027-01');
  assert.equal(d1.detectedBillingMonth.kind, 'advance');
  assert.equal(d1.targetMonth, '2026-12');
  const due = fake([{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [] }]);
  const d2 = getCustomerPaymentDefaults(due, 'c1', DEC28);
  assert.equal(d2.detectedBillingMonth.month, '2026-12');
  assert.equal(d2.earliestUnpaidMonth, '2026-12');
});

test('save: 28 Dec advance records targetMonth January, receipt names it', () => {
  const settled = fake([{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [{ id: 'p1', date: '2026-12-03', amount: 2000, method: 'Cash' }] }]);
  const result = executeQuickCollection(settled, {
    customerId: 'c1', month: '2026-12', amount: 2000, date: '2026-12-28',
    method: 'Cash', kind: 'advance', advanceTargetMonth: '2027-01'
  }, DEC28);
  const customer = result.nextState.customers[0];
  const bill = customer.bills.find((b) => b.month === '2026-12');
  const payment = bill.payments.find((p) => p.targetMonth === '2027-01');
  assert.ok(payment, 'advance payment carries January target');
  assert.equal(payment.date, '2026-12-28');
  const receipt = buildPaymentReceipt(customer, bill, payment);
  assert.equal(receipt.advanceTargetMonth, '2027-01');
  // Chief receipt wazahat: bakaya zero + advance = January bill,
  // receipt billing month January, QC display month January,
  // origin month stays December for lookup, next due February.
  assert.equal(receipt.billingMonth, '2027-01');
  assert.equal(result.receipt.billingMonth, '2027-01');
  assert.equal(result.receipt.month, '2026-12');
  assert.equal(latestAdvanceTargetMonth(customer), '2027-01');
  assert.equal(nextDueMonthAfterAdvance(customer, '2027-01'), '2027-02');
});

test('advance clearing a December due keeps December billing month', () => {
  const due = fake([{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [] }]);
  const result = executeQuickCollection(due, {
    customerId: 'c1', month: '2026-12', amount: 2000, date: '2026-12-28',
    method: 'Cash', kind: 'advance', advanceTargetMonth: '2027-01'
  }, DEC28);
  assert.equal(result.receipt.billingMonth, '2026-12');
  const customer = result.nextState.customers[0];
  const bill = customer.bills.find((b) => b.month === '2026-12');
  const payment = bill.payments.find((p) => p.targetMonth === '2027-01');
  assert.equal(buildPaymentReceipt(customer, bill, payment).billingMonth, '2026-12');
});

test('wiring pins + i18n parity', () => {
  const qc = read('nav-quick-collect.js'), index = read('index.html'), receipt = read('receipt.js');
  assert.ok(index.includes('id="quickCollectAutoMonthSelect"'));
  assert.ok(index.includes('id="quickCollectAutoMonthLine"'));
  assert.ok(qc.includes('renderAutoBillingMonth()'));
  assert.ok(qc.includes('autoMonthManual = true'));
  assert.ok(qc.includes('autoMonth: autoMonthSelect?.value'));
  assert.ok(receipt.includes('Advance For Month'));
  assert.ok(index.includes('id="quickCollectAutoDueDate"'));
  assert.ok(qc.includes('nextDueDateOverride: autoDueDateInput.value'));
  assert.ok(read('app.js').includes('nextDueMonthAfterAdvance(customer, nextMonth)'));
  for (const k of ['qc_auto_month_label', 'qc_auto_month_due', 'qc_auto_month_current', 'qc_auto_month_month_end', 'qc_auto_month_advance', 'qc_auto_month_manual', 'qc_auto_due_label', 'qc_auto_due_manual']) {
    assert.ok(TRANSLATIONS.en[k] && TRANSLATIONS.ur[k], k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
