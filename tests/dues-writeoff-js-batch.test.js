// Dues arrears-writeoffs/bad-debt JS batch — 20 verified fixes
// (pattern-fake data only). Second pass after dues-arrears batch:
// 1 corrupt cents 2 identity control chars 3 duplicate differing bill
// 4 reconcile text truth 5 identity/display caps 6 bills cap
// 7 year floor 8 deleted bill 9 blank customer id 10 unknown status
// 11 deleted customer 12 amount-only restore 13 early restore
// 14 partial stamp 15 canonical BD id 16 save failure 17 dup share max
// 18 future month 19 before archived 20 CSV pipe formula
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../arrears-writeoffs.js';
import * as B from '../bad-debt-ledger.js';

const rec = (o = {}) => ({ id: 'WO-1', customerId: 'C1', bills: [{ billId: 'B1', amount: 100 }], reason: 'gone', approver: 'owner', approvalId: 'AP1', writeOffDate: '2026-12-01', ...o });

test('1 arrears corrupt cents refuses, blank cents still uses rupees', () => {
  for (const bad of [100.5, true, '0x10', 'junk', [100]]) {
    assert.equal(A.writeOffAmountCents({ amountCents: bad, amount: 5 }, 'amountCents', 'amount'), null, String(bad));
  }
  assert.equal(A.writeOffAmountCents({ amountCents: '', amount: 5 }, 'amountCents', 'amount'), 500);
  assert.equal(A.writeOffAmountCents({ amountCents: '۱۰۰۰۰', amount: 5 }, 'amountCents', 'amount'), 10000);
});

test('2 identity control characters refuse in both modules', () => {
  // plan115 pins reconcile as bill-id based, so identity hygiene is
  // enforced at the record boundary instead of in reconcile.
  assert.equal(A.normalizeWriteOff(rec({ id: 'WO\n1' })), null);
  assert.equal(A.normalizeWriteOff(rec({ customerId: 'C\u00001' })), null);
  assert.equal(A.normalizeWriteOff(rec({ bills: [{ billId: 'B\t1', amount: 1 }] })), null);
  assert.equal(A.findWriteOff([rec()], 'WO\n1'), null);
  assert.deepEqual(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c\n1', amount: 100 }]), []);
  assert.equal(B.badDebtWriteOffQuote({ id: 'c\u00001', archived: true }, [], 100).eligible, false);
  assert.notEqual(A.normalizeWriteOff(rec({ reason: 'line one\nline two' })), null);
});

test('3 arrears reconcile: duplicate bill with different figures never reconciles', () => {
  const r = A.reconcileDues(
    [{ id: 'B1', customerId: 'C1', amount: 100 }, { id: 'B1', customerId: 'C1', amount: 999 }], [rec()]);
  assert.equal(r.totalCents, 10000);
  assert.equal(r.duplicateBills.length, 1);
  assert.equal(r.reconciles, false);
  const same = A.reconcileDues(
    [{ id: 'B1', customerId: 'C1', amount: 100 }, { id: 'B1', customerId: 'C1', amount: 100 }], [rec()]);
  assert.equal(same.reconciles, true);
});

test('4 arrears reconcile text recomputes truth from figures', () => {
  const lying = A.reconcileDuesText({ totalCents: 10000, liveCents: 5000, writtenOffCents: 0, reconciles: true, unmatchedCents: 0, excessCents: 0 });
  assert.doesNotMatch(lying, /Reconciles exactly/);
  assert.match(lying, /does not equal/);
  const empty = A.reconcileDuesText({ totalCents: 10000, liveCents: 5000, writtenOffCents: 0, reconciles: false, unmatchedCents: 0, excessCents: 0 });
  assert.doesNotMatch(empty, /Does not reconcile: \./);
  assert.match(A.reconcileDuesText(A.reconcileDues([{ id: 'B1', customerId: 'C1', amount: 100 }], [rec()])), /Reconciles exactly/);
});

test('5 arrears overlong identity refuses, display text capped', () => {
  assert.equal(A.normalizeWriteOff(rec({ id: 'x'.repeat(500) })), null);
  assert.equal(A.normalizeWriteOff(rec({ customerId: 'x'.repeat(500) })), null);
  assert.equal(A.normalizeWriteOff(rec({ bills: [{ billId: 'x'.repeat(500), amount: 1 }] })), null);
  assert.equal(A.normalizeWriteOff(rec({ reason: 'y'.repeat(5000) })).reason.length, 500);
});

test('6 arrears bills count cap refuses corrupt mega-record', () => {
  const bills = Array.from({ length: 601 }, (_, i) => ({ billId: 'B' + i, amount: 1 }));
  assert.equal(A.normalizeWriteOff(rec({ bills })), null);
  assert.notEqual(A.normalizeWriteOff(rec({ bills: bills.slice(0, 12) })), null);
});

test('7 year floor: pre-1000 dates refused in both modules', () => {
  assert.equal(A.validWriteOffDate('0999-01-01'), false);
  assert.equal(A.validWriteOffDate('2026-12-01'), true);
  assert.equal(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, writeOffDate: '0999-01-01' }])[0].writeOffDate, '');
});

test('8 arrears deleted/cancelled bill is not a live due', () => {
  for (const gone of [{ deleted: true }, { isDeleted: 'yes' }, { status: 'Deleted' }, { cancelled: 1 }]) {
    const r = A.reconcileDues([{ id: 'B1', customerId: 'C1', amount: 100, ...gone }], [rec()]);
    assert.equal(r.totalCents, 0, JSON.stringify(gone));
    assert.equal(r.liveCents, 0);
    assert.equal(r.unmatchedCents, 10000);
  }
});

test('9 bad-debt blank customer id never stamps bills', () => {
  assert.equal(B.badDebtWriteOffQuote({ archived: true }, [], 100).eligible, false);
  assert.equal(B.badDebtWriteOffQuote({ id: '  ', archived: true }, [], 100).reason, 'no-customer');
  assert.throws(() => B.writeOffBadDebt([], { archived: true, bills: [{ month: '2026-08' }] },
    [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' }), /Customer not found/);
});

test('10 bad-debt unknown status dropped, missing legacy status kept', () => {
  for (const status of ['deleted', 'void', 'cancelled', true, {}]) {
    assert.deepEqual(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, status }]), [], String(status));
  }
  assert.equal(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: 100 }])[0].status, 'written-off');
  assert.equal(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, status: ' RESTORED ', restoredAt: '2026-11-01' }])[0].status, 'restored');
});

test('11 bad-debt deleted customer cannot be written off', () => {
  for (const gone of [{ deleted: true }, { isDeleted: 'yes' }, { status: 'deleted' }, { cancelled: 1 }]) {
    const q = B.badDebtWriteOffQuote({ id: 'c1', archived: true, ...gone }, [], 100);
    assert.equal(q.eligible, false, JSON.stringify(gone));
    assert.equal(q.reason, 'deleted');
  }
  assert.throws(() => B.writeOffBadDebt([], { id: 'c1', archived: true, deleted: true, bills: [{ month: '2026-08' }] },
    [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' }), /deleted customer/);
});

test('12 bad-debt amount-only entry restore refuses, stays active', () => {
  const entries = [{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, bills: [], status: 'written-off' }];
  assert.throws(() => B.restoreBadDebt(entries,
    { id: 'c1', bills: [{ month: '2026-08', badDebtWriteOffAmount: 100 }] }, { date: '2026-12-02' }), /no recorded bill shares/);
  assert.equal(B.activeBadDebtFor(entries, 'c1').badDebtId, 'BD-101');
});

test('13 bad-debt restore before write-off date refuses', () => {
  const entries = [{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, bills: [{ month: '2026-08', amount: 100 }], status: 'written-off', writeOffDate: '2026-12-01' }];
  assert.throws(() => B.restoreBadDebt(entries,
    { id: 'c1', bills: [{ month: '2026-08', badDebtWriteOffAmount: 100 }] }, { date: '2026-11-01' }), /before the write-off date/);
});

test('14 bad-debt partial stamp refuses whole write-off', () => {
  const cust = { id: 'c1', archived: true, bills: [{ month: '2026-08' }] };
  assert.throws(() => B.writeOffBadDebt([], cust,
    [{ month: '2026-08', balanceDue: 100 }, { month: '2026-09', balanceDue: 50 }], { date: '2026-12-01' }), /Refresh and try again/);
  assert.equal(cust.bills[0].badDebtWriteOffAmount, undefined);
});

test('15 bad-debt canonical id: leading zeros dedupe, BD-0 dropped', () => {
  const s = B.sanitizeBadDebts([
    { badDebtId: 'BD-0101', customerId: 'c1', amount: 100 },
    { badDebtId: 'BD-101', customerId: 'c2', amount: 100 },
    { badDebtId: 'BD-0', customerId: 'c3', amount: 100 }]);
  assert.equal(s.length, 1);
  assert.equal(s[0].badDebtId, 'BD-101');
  assert.equal(B.nextBadDebtId(s), 'BD-102');
});

test('16 bad-debt save failure returns false, success true', () => {
  assert.equal(B.saveBadDebts([], { setItem() { throw new Error('quota'); } }), false);
  const store = new Map();
  assert.equal(B.saveBadDebts([], { setItem: (k, v) => store.set(k, v) }), true);
  assert.equal(B.saveBadDebts([], null), false);
});

test('17 bad-debt duplicate month share keeps the larger share', () => {
  const s = B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: 999,
    bills: [{ month: '2026-08', amount: 40 }, { month: '2026-08', amount: 100 }] }]);
  assert.equal(s[0].amount, 100);
  assert.deepEqual(s[0].bills, [{ month: '2026-08', amount: 100 }]);
});

test('18 bad-debt future bill month cannot be written off', () => {
  assert.throws(() => B.writeOffBadDebt([], { id: 'c1', archived: true, bills: [{ month: '2027-01' }] },
    [{ month: '2027-01', balanceDue: 100 }], { date: '2026-12-01' }), /future bill month/);
});

test('19 bad-debt write-off before archiving refuses', () => {
  assert.throws(() => B.writeOffBadDebt([], { id: 'c1', archived: true, archivedAt: '2026-12-10T10:00', bills: [{ month: '2026-08' }] },
    [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' }), /before the customer was archived/);
  const ok = B.writeOffBadDebt([], { id: 'c1', archived: true, archivedAt: '2026-11-10T10:00', bills: [{ month: '2026-08' }] },
    [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' });
  assert.equal(ok.entry.amount, 100);
});

test('20 arrears CSV pipe/percent formula defused', () => {
  assert.match(A.writeOffCsv([rec({ reason: '|calc' })]), /'\|calc/);
  assert.match(A.writeOffCsv([rec({ reason: '%calc' })]), /'%calc/);
  assert.match(A.writeOffCsv([rec({ reason: '=SUM(A1)' })]), /'=SUM\(A1\)/);
});
