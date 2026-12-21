// Dues arrears/bad-debt/balance re-audit JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data. CSS untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../arrears-writeoffs.js';
import * as B from '../bad-debt-ledger.js';
import * as C from '../balance-confirmations.js';
const wo = (o = {}) => ({ id: 'W1', customerId: 'C1', customerName: 'Fake', bills: [{ billId: 'B1', amount: 100 }], reason: 'gone', approver: 'Owner', approvalId: 'A1', writeOffDate: '2026-12-01', ...o });
const bd = (o = {}) => ({ badDebtId: 'BD-101', customerId: 'C1', amount: 100, bills: [{ month: '2026-11', amount: 100 }], writeOffDate: '2026-12-01', status: 'written-off', ...o });
const cf = (o = {}) => ({ id: 'CF1', customer: 'C1', customerName: 'Fake', balance: 100, date: '2026-12-01', method: 'message', recordedBy: 'Owner', note: 'ok', ...o });
const TAT = 'ـ';
const checks = [
  ['1 arrears slash/invisible/datetime date canonical, bad time + 9999 refused', () => {
    assert.equal(A.validWriteOffDate('2026/12/01'), true);
    assert.equal(A.validWriteOffDate('2026-​12-01'), true);
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026/12/01' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026-12-01T10:30' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026-12-01T25:00' })), null);
    assert.equal(A.validWriteOffDate('9999-12-01'), false);
  }],
  ['2 arrears lakh grouping + Arabic separator, bad grouping refused', () => {
    assert.equal(A.writeOffAmountCents({ amount: '1,00,000' }, 'amountCents', 'amount'), 10000000);
    assert.equal(A.writeOffAmountCents({ amount: '1٬000' }, 'amountCents', 'amount'), 100000);
    assert.equal(A.writeOffAmountCents({ amount: '1,0,000' }, 'amountCents', 'amount'), null);
    assert.equal(A.writeOffAmountCents({ amountCents: '1,00,000' }, 'amountCents', 'amount'), 100000);
  }],
  ['3 arrears Urdu/trailing-dot placeholder refused/cleared', () => {
    assert.equal(A.normalizeWriteOff(wo({ reason: 'نامعلوم' })), null);
    assert.equal(A.normalizeWriteOff(wo({ id: 'unknown.' })), null);
    assert.equal(A.normalizeWriteOff(wo({ customerName: 'معلوم نہیں' })).customerName, '');
  }],
  ['4 arrears canonical identity match case/tatweel/dot', () => {
    assert.equal(A.normalizeWriteOffList([wo(), wo({ id: 'w1.', bills: [{ billId: 'B2', amount: 5 }] })]).length, 1);
    assert.equal(A.normalizeWriteOffList([wo(), wo({ id: 'W2', bills: [{ billId: `b${TAT}1`, amount: 5 }] })]).length, 1);
    assert.ok(A.findWriteOff([wo()], 'w1'));
    assert.equal(A.isBillWrittenOff([wo()], 'b1.'), true);
    assert.equal(A.writeOffsForCustomer([wo()], 'c1').length, 1);
  }],
  ['5 arrears getter safety keeps good rows', () => {
    const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
    assert.equal(A.normalizeWriteOff(bad), null);
    assert.equal(A.normalizeWriteOffList([bad, wo()]).length, 1);
    const badBill = { id: 'B9' }; Object.defineProperty(badBill, 'amount', { get() { throw new Error('x'); } });
    const r = A.reconcileDues([badBill, { id: 'B1', customerId: 'C1', amount: 100 }], [wo()]);
    assert.equal(r.totalCents, 10000); assert.equal(r.reconciles, true);
  }],
  ['6 arrears gone bill status/flag spellings excluded', () => {
    const r = A.reconcileDues([
      { id: 'B1', customerId: 'C1', amount: 100 },
      { id: 'B2', customerId: 'C1', amount: 50, status: 'deleted.' },
      { id: 'B3', customerId: 'C1', amount: 50, deleted: 'yes.' },
      { id: 'B4', customerId: 'C1', amount: 50, cancelled: 'ہاں' },
    ], [wo()]);
    assert.equal(r.totalCents, 10000);
  }],
  ['7 arrears invisible/fullwidth amount string reads', () => {
    assert.equal(A.writeOffAmountCents({ amount: '1​000' }, 'amountCents', 'amount'), 100000);
    assert.equal(A.writeOffAmountCents({ amount: '﻿100' }, 'amountCents', 'amount'), 10000);
  }],
  ['8 bad-debt slash/datetime dates canonical, bad time + 9999 refused', () => {
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026/12/01' })])[0].writeOffDate, '2026-12-01');
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026-12-01T10:30:00' })])[0].writeOffDate, '2026-12-01');
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026-12-01T25:00' })])[0].writeOffDate, '');
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '9999-12-01' })])[0].writeOffDate, '');
  }],
  ['9 bad-debt month slash canonical, absurd year refused', () => {
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '2026/11', amount: 100 }] })])[0].bills[0].month, '2026-11');
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '9999-11', amount: 100 }], amount: 0 })]).length, 0);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '0999-11', amount: 100 }], amount: 0 })]).length, 0);
  }],
  ['10 bad-debt sub-cent amount refused not rounded', () => {
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: 10.005 })]).length, 0);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '2026-11', amount: 10.005 }], amount: 0 })]).length, 0);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true }, [], 10.005).reason, 'no-balance');
  }],
  ['11 bad-debt lakh grouping + Arabic separator', () => {
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: '1,00,000' })])[0].amount, 100000);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: '1٬000' })])[0].amount, 1000);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: '1,0,000' })]).length, 0);
  }],
  ['12 bad-debt archived flag spellings, deleted still blocks', () => {
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: 1 }, [], 100).eligible, true);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: 'yes.' }, [], 100).eligible, true);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true, status: 'deleted.' }, [], 100).reason, 'deleted');
  }],
  ['13 bad-debt Urdu placeholder + canonical customer guard', () => {
    assert.equal(B.sanitizeBadDebts([bd({ customerId: 'نامعلوم' })]).length, 0);
    assert.ok(B.activeBadDebtFor([bd()], 'c1'));
    assert.equal(B.sanitizeBadDebts([bd(), bd({ badDebtId: 'BD-102', customerId: `c${TAT}1` })]).length, 1);
    assert.equal(B.sanitizeBadDebts([bd({ writeOffReason: 'نامعلوم' })])[0].writeOffReason, '');
  }],
  ['14 bad-debt getter safety + next id Urdu digits', () => {
    const bad = {}; Object.defineProperty(bad, 'badDebtId', { get() { throw new Error('x'); } });
    assert.equal(B.sanitizeBadDebts([bad, bd()]).length, 1);
    assert.equal(B.nextBadDebtId([{ badDebtId: 'BD-۱۰۱' }]), 'BD-102');
    assert.equal(B.sanitizeBadDebts([bd({ badDebtId: 'BD-۱۰۱' })])[0].badDebtId, 'BD-101');
  }],
  ['15 balance slash/invisible/datetime date canonical, bad time + 9999 refused', () => {
    assert.equal(C.validBalanceConfirmationDate('2026/12/01'), '2026-12-01');
    assert.equal(C.validBalanceConfirmationDate('2026-​12-01'), '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026-12-01T10:30' })).date, '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026-12-01T25:00' })), null);
    assert.equal(C.validBalanceConfirmationDate('9999-12-01'), null);
  }],
  ['16 balance lakh grouping + Arabic separator, bad grouping refused', () => {
    assert.equal(C.balanceConfirmationAmountCents({ balance: '1,00,000' }), 10000000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '1٬000' }), 100000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '1,0,000' }), null);
  }],
  ['17 balance Urdu method spellings fold', () => {
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'پیغام' })).method, 'message');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'حاضری' })).method, 'in-person');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'کاغذ' })).method, 'paper');
    assert.equal(C.balanceConfirmationMethodLabel('پیغام'), 'By message');
  }],
  ['18 balance Urdu/trailing-dot placeholder refused/cleared', () => {
    assert.equal(C.normalizeBalanceConfirmation(cf({ customer: 'نامعلوم' })), null);
    assert.equal(C.normalizeBalanceConfirmation(cf({ id: 'unknown.' })), null);
    assert.equal(C.normalizeBalanceConfirmation(cf({ customerName: 'معلوم نہیں', note: '?' })).customerName, '');
  }],
  ['19 balance canonical identity match case/tatweel', () => {
    assert.equal(C.normalizeBalanceConfirmationList([cf(), cf({ id: 'CF2', customer: 'c1' })]).length, 1);
    assert.ok(C.findBalanceConfirmation([cf()], 'cf1'));
    assert.equal(C.confirmationsForCustomer([cf()], `c${TAT}1`).length, 1);
    assert.equal(C.removeBalanceConfirmation([cf()], 'CF1.').length, 0);
  }],
  ['20 balance getter safety keeps good rows', () => {
    const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
    assert.equal(C.normalizeBalanceConfirmation(bad), null);
    assert.equal(C.normalizeBalanceConfirmationList([bad, cf()]).length, 1);
  }],
];
for (const [name, fn] of checks) test(name, fn);
