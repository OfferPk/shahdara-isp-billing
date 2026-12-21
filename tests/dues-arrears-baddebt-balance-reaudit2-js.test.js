// Dues arrears/bad-debt/balance re-audit 2 JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data. CSS untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../arrears-writeoffs.js';
import * as B from '../bad-debt-ledger.js';
import * as C from '../balance-confirmations.js';
const wo = (o = {}) => ({ id: 'W1', customerId: 'C1', customerName: 'Fake', bills: [{ billId: 'B1', amount: 100 }], reason: 'gone', approver: 'Owner', approvalId: 'A1', writeOffDate: '2026-12-01', ...o });
const bd = (o = {}) => ({ badDebtId: 'BD-101', customerId: 'C1', amount: 100, bills: [{ month: '2026-11', amount: 100 }], writeOffDate: '2026-12-01', status: 'written-off', ...o });
const cf = (o = {}) => ({ id: 'CF1', customer: 'C1', customerName: 'Fake', balance: 100, date: '2026-12-01', method: 'message', recordedBy: 'Owner', note: 'ok', ...o });
const checks = [
  ['1 arrears bill gone in state behind status, voided/trashed, flag 1/haan', () => {
    const r = A.reconcileDues([
      { id: 'B1', customerId: 'C1', amount: 100 },
      { id: 'B2', amount: 50, status: 'active', state: 'deleted' },
      { id: 'B3', amount: 50, status: 'unknown', state: 'cancelled' },
      { id: 'B4', amount: 50, status: 'voided' },
      { id: 'B5', amount: 50, state: 'trashed' },
      { id: 'B6', amount: 50, deleted: '1' },
      { id: 'B7', amount: 50, cancelled: 'haan' },
    ], [wo()]);
    assert.equal(r.totalCents, 10000); assert.equal(r.reconciles, true);
  }],
  ['2 arrears write-off record gone in either field refused', () => {
    for (const o of [{ deleted: true }, { status: 'cancelled' }, { state: 'deleted' }, { status: 'active', state: 'voided' }]) {
      assert.equal(A.normalizeWriteOff(wo(o)), null);
    }
    assert.equal(A.normalizeWriteOffList([wo({ state: 'deleted' }), wo({ id: 'W2', bills: [{ billId: 'B2', amount: 1 }] })]).length, 1);
  }],
  ['3 arrears punctuated placeholder refused/cleared', () => {
    for (const s of ['(unknown)', 'unknown!', '[n/a]', 'نامعلوم۔', 'not-set', 'n / a']) {
      assert.equal(A.normalizeWriteOff(wo({ reason: s })), null, s);
    }
    assert.equal(A.normalizeWriteOff(wo({ customerName: '(unknown)' })).customerName, '');
    assert.equal(A.normalizeWriteOff(wo({ id: '[unknown]' })), null);
  }],
  ['4 arrears dot date and space/lower-t datetime canonical, bad time refused', () => {
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026.12.01' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026-12-01 10:30' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026-12-01t10:30' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026.12.01 25:00' })), null);
  }],
  ['5 arrears currency/plus/Arabic-decimal/unicode-minus amount reads', () => {
    assert.equal(A.writeOffAmountCents({ amount: 'Rs. 1,000' }, 'amountCents', 'amount'), 100000);
    assert.equal(A.writeOffAmountCents({ amount: '+1000' }, 'amountCents', 'amount'), 100000);
    assert.equal(A.writeOffAmountCents({ amount: '١٠٠٫٥٠' }, 'amountCents', 'amount'), 10050);
    assert.equal(A.writeOffAmountCents({ amount: '−100' }, 'amountCents', 'amount'), -10000);
    assert.equal(A.writeOffAmountCents({ amount: '1000 PKR' }, 'amountCents', 'amount'), 100000);
    assert.equal(A.writeOffAmountCents({ amount: 'Rs. 1,0,000' }, 'amountCents', 'amount'), null);
  }],
  ['6 arrears unsafe reconcile total and gone-duplicate conflict never reconcile', () => {
    const huge = A.reconcileDues(Array.from({ length: 100 }, (_, i) => ({ id: 'B' + i, amount: 1e12 })), []);
    assert.equal(huge.reconciles, false);
    const dup = A.reconcileDues([{ id: 'B1', amount: 100 }, { id: 'B1', amount: 999, status: 'deleted' }], []);
    assert.equal(dup.duplicateBills.length, 1); assert.equal(dup.reconciles, false);
    const risen = A.reconcileDues([{ id: 'B1', amount: 100, status: 'deleted' }, { id: 'B1', amount: 100 }], []);
    assert.equal(risen.totalCents, 0); assert.equal(risen.reconciles, false);
  }],
  ['7 arrears reconcile text getter-safe, fractional cents dash', () => {
    const bad = {}; Object.defineProperty(bad, 'totalCents', { get() { throw new Error('x'); } });
    assert.match(A.reconcileDuesText(bad), /Rs\. —/);
    assert.match(A.reconcileDuesText({ totalCents: 100.5, liveCents: 100.5, writtenOffCents: 0, reconciles: true }), /Rs\. —/);
  }],
  ['8 bad-debt customer gone in state behind status, archived 1/haan spellings', () => {
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true, status: 'active', state: 'deleted' }, [], 100).reason, 'deleted');
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true, state: 'voided' }, [], 100).reason, 'deleted');
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: '1' }, [], 100).eligible, true);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: 'haan' }, [], 100).eligible, true);
  }],
  ['9 bad-debt entry status/state both read, write-off/restore spellings', () => {
    assert.equal(B.sanitizeBadDebts([bd({ status: undefined, state: 'restored', restoredAt: '2026-12-05' })])[0].status, 'restored');
    assert.equal(B.sanitizeBadDebts([bd({ status: 'written-off', state: 'restored', restoredAt: '2026-12-05' })])[0].status, 'restored');
    assert.equal(B.sanitizeBadDebts([bd({ deleted: true })]).length, 0);
    assert.equal(B.sanitizeBadDebts([bd({ status: 'write-off' })])[0].status, 'written-off');
    assert.equal(B.sanitizeBadDebts([bd({ status: 'restore', restoredAt: '2026-12-05' })])[0].status, 'restored');
    assert.equal(B.activeBadDebtFor([bd({ state: 'restored' })], 'C1'), null);
  }],
  ['10 bad-debt punctuated placeholder cleared, reason cap keeps surrogate pair whole', () => {
    assert.equal(B.sanitizeBadDebts([bd({ writeOffReason: '(unknown)' })])[0].writeOffReason, '');
    assert.equal(B.sanitizeBadDebts([bd({ customerId: '[unknown]' })]).length, 0);
    const out = B.sanitizeBadDebts([bd({ writeOffReason: 'a'.repeat(199) + '😀tail' })])[0].writeOffReason;
    assert.equal(/[\uD800-\uDBFF]$/.test(out), false);
  }],
  ['11 bad-debt dot/space dates and dot/full-date months canonical', () => {
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026.12.01' })])[0].writeOffDate, '2026-12-01');
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026-12-01 10:30' })])[0].writeOffDate, '2026-12-01');
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '2026.11', amount: 100 }] })])[0].bills[0].month, '2026-11');
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '2026-11-01', amount: 100 }] })])[0].bills[0].month, '2026-11');
    assert.equal(B.sanitizeBadDebts([bd({ writeOffDate: '2026.12.01 25:00' })])[0].writeOffDate, '');
  }],
  ['12 bad-debt currency/plus/Arabic-decimal amount reads', () => {
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: 'Rs. 1,000' })])[0].amount, 1000);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true }, [], '+1000').amount, 1000);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: '١٠٠٫٥٠' })])[0].amount, 100.5);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true }, [], 'Rs. 1,0,000').eligible, false);
  }],
  ['13 bad-debt restore flips canonical id spellings, next id reads them', () => {
    for (const id of ['BD-0101', 'bd-101', 'BD-101.']) {
      const r = B.restoreBadDebt([bd({ badDebtId: id })], { id: 'C1', bills: [{ month: '2026-11', badDebtWriteOffAmount: 100 }] }, { date: '2026-12-05' });
      assert.equal(r.entries[0].status, 'restored', id);
      assert.equal(r.entry.status, 'restored', id);
    }
    assert.equal(B.nextBadDebtId([{ badDebtId: 'BD-101.' }]), 'BD-102');
    assert.equal(B.nextBadDebtId([{ badDebtId: 'BD 101' }]), 'BD-102');
    assert.equal(B.sanitizeBadDebts([bd({ badDebtId: 'BD_101' })])[0].badDebtId, 'BD-101');
  }],
  ['14 bad-debt deleted bill never stamped, dot archivedAt audit order', () => {
    assert.throws(() => B.writeOffBadDebt([], { id: 'C1', archived: true, bills: [{ month: '2026-11', status: 'active', state: 'deleted' }] }, [{ month: '2026-11', balanceDue: 100 }], { date: '2026-12-01' }), /Refresh|no unpaid balance/);
    assert.throws(() => B.writeOffBadDebt([], { id: 'C1', archived: true, archivedAt: '2026.12.10', bills: [{ month: '2026-11' }] }, [{ month: '2026-11', balanceDue: 100 }], { date: '2026-12-01' }), /before the customer was archived/);
  }],
  ['15 balance confirmation gone in either field refused', () => {
    for (const o of [{ deleted: true }, { status: 'deleted' }, { state: 'cancelled' }, { status: 'active', state: 'voided' }]) {
      assert.equal(C.normalizeBalanceConfirmation(cf(o)), null);
    }
    assert.equal(C.normalizeBalanceConfirmationList([cf({ state: 'deleted' }), cf({ id: 'CF2', customer: 'C2' })]).length, 1);
  }],
  ['16 balance punctuated placeholder refused/cleared', () => {
    for (const s of ['(unknown)', 'unknown!', '[n/a]', 'نامعلوم۔']) {
      assert.equal(C.normalizeBalanceConfirmation(cf({ customer: s })), null, s);
    }
    assert.equal(C.normalizeBalanceConfirmation(cf({ customerName: '(unknown)', note: 'unknown!' })).customerName, '');
    assert.equal(C.normalizeBalanceConfirmation(cf({ note: 'unknown!' })).note, '');
  }],
  ['17 balance dot date and space/lower-t datetime canonical, bad time refused', () => {
    assert.equal(C.validBalanceConfirmationDate('2026.12.01'), '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026-12-01 10:30' })).date, '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026-12-01t10:30' })).date, '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026.12.01 25:00' })), null);
  }],
  ['18 balance currency/plus/Arabic-decimal/unicode-minus amount reads', () => {
    assert.equal(C.balanceConfirmationAmountCents({ balance: 'Rs. 1,000' }), 100000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '+1000' }), 100000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '١٠٠٫٥٠' }), 10050);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '−100' }), -10000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: 'Rs. 1,0,000' }), null);
  }],
  ['19 balance replacement takes last position, CSV pipe/percent defused', () => {
    assert.deepEqual(C.normalizeBalanceConfirmationList([cf(), cf({ id: 'CF2', customer: 'C2' }), cf({ id: 'CF3', balance: 200 })]).map((x) => x.id), ['CF2', 'CF3']);
    assert.deepEqual(C.normalizeBalanceConfirmationList([cf(), cf({ id: 'CF2', customer: 'C2' }), cf({ customer: 'C3', date: '2026-12-02' })]).map((x) => x.id), ['CF2', 'CF1']);
    const csv = C.balanceConfirmationCsv([cf({ note: '|cmd' }), cf({ id: 'CF2', customer: 'C2', note: '%cmd' })]);
    assert.match(csv, /'\|cmd/); assert.match(csv, /'%cmd/);
  }],
  ['20 balance WhatsApp/SMS method is message, label follows', () => {
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'whatsapp' })).method, 'message');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'SMS' })).method, 'message');
    assert.equal(C.balanceConfirmationMethodLabel('whatsapp'), 'By message');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'smoke-signal' })), null);
  }],
];
for (const [name, fn] of checks) test(name, fn);
