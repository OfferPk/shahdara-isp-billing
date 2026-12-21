// Dues ledger amount-range / single-day / collector re-audit JS batch.
// Pattern-fake fixtures only; plan453/plan454/plan462 pins kept
// (strict bound/day validators, 'false'/'nahi', paid/partial live).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../ledger-amount-range.js';
import * as D from '../ledger-single-day.js';
import * as C from '../ledger-collector.js';
const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } });

test('1 bound spellings', () => {
    assert.equal(A.normalizeLedgerAmount('Rs: 1,000'), 1000);
    assert.equal(A.normalizeLedgerAmount('PKR. 2000'), 2000);
    assert.equal(A.normalizeLedgerAmount('1500/-'), 1500);
    assert.equal(A.normalizeLedgerAmount('Rs\u00a01,000/-'), 1000);
    assert.equal(A.normalizeLedgerAmount('1,500.5'), null);
    assert.equal(A.normalizeLedgerAmount('-500'), null);
});

test('2 entry amount currency/arabic-sep', () => {
    assert.equal(A.ledgerAmountRangeMatches({ amount: 'Rs. 1,500' }, 1000, 2000), true);
    assert.equal(A.ledgerAmountRangeMatches({ amount: '١٬٥٠٠' }, 1000, 2000), true);
    assert.equal(A.ledgerAmountRangeMatches({ amount: '1 500/-' }, 1000, 2000), true);
    assert.equal(A.ledgerAmountRangeMatches({ amount: '0x5dc' }, 1000, 2000), false);
});

test('3 gone both fields amount summary', () => {
    assert.deepEqual(A.ledgerAmountRangeSummary([
      { amount: 1000, status: 'Voided.' }, { amount: 500, state: 'deleted' },
      { amount: 300, voided: 'haan' }, { amount: 200, isDeleted: 'yes' },
      { amount: 700, status: 'paid', voided: 'false' },
    ]), { count: 1, total: 700 });
});

test('4 canonical duplicate + placeholder id amount', () => {
    assert.deepEqual(A.ledgerAmountRangeSummary([
      { paymentId: 'P-01.', amount: 1000 }, { paymentId: ' p-01 ', amount: 1000 },
      { paymentId: 'n/a', amount: 500 }, { paymentId: '-', amount: 500 },
      { paymentId: '01', amount: 300 }, { paymentId: 1, amount: 300 },
    ]), { count: 4, total: 2300 });
});

test('5 getter guard amount', () => {
    const bad = getter({ amount: 1500, date: '2026-11-05' }, 'voided');
    const bad2 = getter({ date: '2026-11-05' }, 'amount');
    assert.deepEqual(A.ledgerAmountRangeSummary([bad, bad2, { amount: 700 }]), { count: 2, total: 700 });
    assert.equal(A.searchLedgerByAmountRange([bad2, { id: 'y', amount: 1500, date: '2026-11-05' }], 1000, 2000).length, 1);
});

test('6 stored dot/slash/datetime date sort', () => {
    const rows = [
      { id: 'b', amount: 1500, date: '2026.11.06' },
      { id: 'a', amount: 1500, date: '2026/11/05' },
      { id: 'c', amount: 1500, date: '2026-11-04T09:00:00' },
      { id: 'z', amount: 1500, date: '2026.02.31' },
    ];
    assert.deepEqual(A.searchLedgerByAmountRange(rows, 1000, 2000).map((e) => e.id), ['c', 'a', 'b', 'z']);
});

test('7 format currency string', () => {
    assert.equal(A.formatLedgerRupees('Rs 1,500'), 'Rs 1,500');
    assert.equal(A.formatLedgerPkrTotal('PKR 4,500/-'), 'PKR 4,500');
    assert.equal(A.formatLedgerRupees('۱۵۰۰'), 'Rs 1,500');
});

test('8 entry date dot/slash/datetime matches day', () => {
    assert.equal(D.ledgerDayMatches({ date: '2026.11.05' }, '2026-11-05'), true);
    assert.equal(D.ledgerDayMatches({ date: '2026/11/05' }, '2026-11-05'), true);
    assert.equal(D.ledgerDayMatches({ date: '2026-11-05T09:30:00' }, '2026-11-05'), true);
    assert.equal(D.ledgerDayMatches({ date: '2026.11.06' }, '2026-11-05'), false);
    assert.equal(D.normalizeLedgerDay('2026-11-05T00:00'), null);
    assert.equal(D.normalizeLedgerDay('2026-2-5'), null);
});

test('9 recordedAt variants sort', () => {
    const rows = [
      { id: 'b', date: '2026-11-05', customerName: 'B', recordedAt: '2026-11-05 11:00' },
      { id: 'a', date: '2026-11-05', customerName: 'A', recordedAt: '2026-11-05t09:00' },
      { id: 'c', date: '2026-11-05', customerName: 'C', recordedAt: '۲۰۲۶-۱۱-۰۵T۱۰:۰۰' },
    ];
    assert.deepEqual(D.searchLedgerByDay(rows, '2026-11-05').map((e) => e.id), ['a', 'c', 'b']);
});

test('10 gone both fields day summary', () => {
    assert.deepEqual(D.ledgerDaySummary([
      { amount: 1000, status: 'cancelled' }, { amount: 500, state: 'Void.' },
      { amount: 300, archived: 'haan' }, { amount: 700, status: 'partial', voided: 'nahi' },
    ]), { count: 1, total: 700 });
});

test('11 canonical duplicate + placeholder id day', () => {
    assert.deepEqual(D.ledgerDaySummary([
      { paymentId: 'P-02.', amount: 1000 }, { paymentId: 'p-02', amount: 1000 },
      { paymentId: 'unknown', amount: 400 }, { paymentId: 'unknown', amount: 400 },
    ]), { count: 3, total: 1800 });
});

test('12 getter guard day', () => {
    const bad = getter({ id: 'x', date: '2026-11-05', recordedAt: '2026-11-05T09:00' }, 'customerName');
    const bad2 = getter({ id: 'y', customerName: 'A' }, 'date');
    const rows = [bad, bad2, { id: 'a', date: '2026-11-05', customerName: 'A', recordedAt: '2026-11-05T08:00' }];
    assert.deepEqual(D.searchLedgerByDay(rows, '2026-11-05').map((e) => e.id), ['a', 'x']);
});

test('13 name tie-break accent fold', () => {
    const rows = [
      { id: 'f', date: '2026-11-05', customerName: 'Farhan', recordedAt: '2026-11-05T09:00' },
      { id: 'e', date: '2026-11-05', customerName: 'Éhsan', recordedAt: '2026-11-05T09:00' },
    ];
    assert.deepEqual(D.searchLedgerByDay(rows, '2026-11-05').map((e) => e.id), ['e', 'f']);
});

test('14 day range empty bound spellings', () => {
    assert.equal(D.ledgerDayRangeEmptyText('2026-11-05', 'Rs: 1,000', '2000/-'),
      'No entries on 5 Nov 2026 between Rs 1,000 and Rs 2,000.');
});

test('15 collector placeholder variants', () => {
    assert.equal(C.normalizeLedgerCollectorFilter('N.A.'), '');
    assert.equal(C.normalizeLedgerCollectorFilter('not-set'), '');
    assert.equal(C.normalizeLedgerCollectorFilter('—'), '');
    assert.equal(C.normalizeLedgerCollectorFilter('Unknown.'), '');
    assert.deepEqual(C.ledgerCollectors([{ collectedBy: 'N.A.' }, { collectedBy: 'Adeel Raza' }]), ['Adeel Raza']);
});

test('16 collector fallback field', () => {
    assert.equal(C.ledgerCollectorMatches({ collectedBy: '-', collectorName: 'Adeel Raza' }, 'Adeel Raza'), true);
    assert.equal(C.ledgerCollectorMatches({ collectedBy: 'n/a', recordedBy: 'Noman Tariq' }, 'Noman Tariq'), true);
    assert.deepEqual(C.ledgerCollectors([{ collectedBy: '-', collectorName: 'Adeel Raza' }]), ['Adeel Raza']);
    assert.equal(C.ledgerCollectorMatches({ collectedBy: '-', collectorName: '-' }, 'Adeel Raza'), false);
});

test('17 collector accent/tatweel fold', () => {
    assert.equal(C.ledgerCollectorMatches({ collectedBy: 'Ádeel Raza' }, 'Adeel Raza'), true);
    assert.equal(C.ledgerCollectorMatches({ collectedBy: 'Adeel\u0640 Raza' }, 'Adeel Raza'), true);
    assert.equal(C.ledgerCollectors([{ collectedBy: 'Ádeel Raza' }, { collectedBy: 'Adeel Raza' }]).length, 1);
});

test('18 gone both fields collector summary', () => {
    assert.deepEqual(C.ledgerCollectorSummary([
      { amount: 1000, status: 'voided' }, { amount: 500, state: 'archived' },
      { amount: 300, voided: '1' }, { amount: 700, status: 'paid', voided: 'false' },
    ]), { count: 1, total: 700 });
});

test('19 canonical duplicate + getter collector', () => {
    assert.deepEqual(C.ledgerCollectorSummary([
      { paymentId: 'P-03.', amount: 1000 }, { paymentId: 'p-03', amount: 1000 },
      { paymentId: 'n/a', amount: 200 }, { paymentId: 'n/a', amount: 200 },
    ]), { count: 3, total: 1400 });
    const bad = getter({ amount: 100 }, 'collectedBy');
    assert.deepEqual(C.ledgerCollectors([bad, { collectedBy: 'Adeel Raza' }]), ['Adeel Raza']);
    assert.equal(C.searchLedgerByCollector([bad, { collectedBy: 'Adeel Raza' }], 'Adeel Raza').length, 1);
});

test('20 collector amount currency + empty placeholder', () => {
    assert.deepEqual(C.ledgerCollectorSummary([{ amount: 'Rs 1,500' }, { amount: '١٬٠٠٠' }]), { count: 2, total: 2500 });
    assert.equal(C.ledgerCollectorEmptyText('N.A.'), 'No recorded payments match these filters.');
    assert.equal(C.ledgerCollectorRangeEmptyText('Adeel Raza', 'Rs: 1,000', '2000/-'),
      'No entries collected by Adeel Raza between Rs 1,000 and Rs 2,000.');
});
