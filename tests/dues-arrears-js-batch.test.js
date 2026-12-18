// Dues arrears JS batch — 20 verified fixes (pattern-fake data only).
// 1 arrears text type/bidi 2 amount plain-decimal 3 stored list dedupe
// 4 reconcile duplicate bill 5 Urdu date 6 CSV/HTML escape
// 7 corrupt reconcile text 8 bad-debt amount guard 9 numeric customer id
// 10 status case 11 duplicate month write-off once 12 restore share once
// 13 customerNumber/next id guard 14 Urdu month/date/reason
// 15 at-risk numeric/dup/archived 16 lateness guard 17 thresholds guard
// 18 repeat max + unhappy case 19 Urdu activity/name 20 CSV/HTML/corrupt
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../arrears-writeoffs.js';
import * as B from '../bad-debt-ledger.js';
import * as R from '../at-risk-signals.js';

const rec = (o = {}) => ({ id: 'WO-1', customerId: 'C1', bills: [{ billId: 'B1', amount: 100 }], reason: 'gone', approver: 'owner', approvalId: 'AP1', writeOffDate: '2026-12-01', ...o });

test('1 arrears: bool/object/array text refused, numeric id and bidi-clean name kept', () => {
  assert.equal(A.normalizeWriteOff(rec({ id: true })), null);
  assert.equal(A.normalizeWriteOff(rec({ reason: {} })), null);
  assert.equal(A.normalizeWriteOff(rec({ approver: ['owner'] })), null);
  const ok = A.normalizeWriteOff(rec({ id: 76, customerName: 'Fake\u202EName' }));
  assert.equal(ok.id, '76');
  assert.equal(ok.customerName, 'FakeName');
});

test('2 arrears amount: Urdu/grouped/cents-string in, hex/exp/bool/array/absurd out', () => {
  assert.equal(A.writeOffAmountCents({ amount: '۱,۲۰۰' }, 'amountCents', 'amount'), 120000);
  assert.equal(A.writeOffAmountCents({ amountCents: '۱۲۰۰۰۰' }, 'amountCents', 'amount'), 120000);
  for (const bad of ['0x10', '1e3', true, [100], Infinity, '99999999999999']) {
    assert.equal(A.writeOffAmountCents({ amount: bad }, 'amountCents', 'amount'), null, String(bad));
  }
});

test('3 arrears stored list: duplicate id and already-written bill never double count', () => {
  const list = [rec(), rec(), rec({ id: 'WO-2' })];
  assert.equal(A.normalizeWriteOffList(list).length, 1);
  assert.equal(A.writeOffAmountForBill(list, 'B1'), 10000);
  assert.match(A.writeOffSummaryText(list), /Rs\. 100\.00/);
});

test('4 reconcile: duplicate bill row counted once in total and written-off', () => {
  const dup = A.reconcileDues(
    [{ id: 'B1', customerId: 'C1', amount: 100 }, { id: 'B1', customerId: 'C1', amount: 100 }], [rec()]);
  assert.equal(dup.totalCents, 10000);
  assert.equal(dup.writtenOffCents, 10000);
  assert.equal(dup.reconciles, true);
  assert.deepEqual(A.liveCollectionList(
    [{ id: 'B1', customerId: 'C1', amount: 100 }, { id: 'B1', customerId: 'C1', amount: 100 }], []),
    [{ billId: 'B1', customerId: 'C1', liveCents: 10000, writtenOffCents: 0 }]);
});

test('5 arrears Urdu-digit date stored as ASCII calendar date', () => {
  assert.equal(A.validWriteOffDate('۲۰۲۶-۱۲-۰۱'), true);
  assert.equal(A.normalizeWriteOff(rec({ writeOffDate: '۲۰۲۶-۱۲-۰۱' })).writeOffDate, '2026-12-01');
  assert.equal(A.normalizeWriteOff(rec({ writeOffDate: '۲۰۲۶-۰۲-۳۰' })), null);
});

test('6 arrears CSV formula/CR defused, HTML single quote escaped', () => {
  const csv = A.writeOffCsv([rec({ reason: '=SUM(A1)', customerName: '@evil\rx' })]);
  assert.match(csv, /'=SUM\(A1\)/);
  assert.match(csv, /"'@evil\rx"/);
  assert.match(A.writeOffHtml(rec({ reason: "it's <b>" })), /it&#39;s &lt;b&gt;/);
});

test('7 arrears corrupt reconcile figures render dashes, never NaN', () => {
  const text = A.reconcileDuesText({ totalCents: 'x', liveCents: NaN, writtenOffCents: true, reconciles: false, unmatchedCents: 0, excessCents: 0 });
  assert.doesNotMatch(text, /NaN/);
  assert.match(text, /Rs\. —/);
});

test('8 bad-debt amount: Urdu/grouped in, bool/hex/exp/array out', () => {
  assert.deepEqual(B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', amount: true }]), []);
  assert.equal(B.badDebtWriteOffQuote({ id: 'c1', archived: true }, [], '0x10').eligible, false);
  assert.equal(B.badDebtWriteOffQuote({ id: 'c1', archived: true }, [], '۱,۲۰۰').amount, 1200);
  assert.equal(B.badDebtWriteOffQuote({ id: 'c1', archived: true }, [], [100]).eligible, false);
});

test('9 bad-debt numeric customer id survives register and blocks second write-off', () => {
  const cust = { id: 76, customerNumber: 76, archived: true, bills: [{ month: '2026-08' }] };
  const w = B.writeOffBadDebt([], cust, [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' });
  assert.equal(w.entries.length, 1);
  assert.equal(w.entry.customerId, '76');
  assert.equal(B.activeBadDebtFor(w.entries, 76).badDebtId, 'BD-101');
  assert.throws(() => B.writeOffBadDebt(w.entries, cust, [{ month: '2026-08', balanceDue: 100 }], { date: '2026-12-02' }), /already/);
});

test('10 bad-debt status case: RESTORED stays restored, never active again', () => {
  const [entry] = B.sanitizeBadDebts([{ badDebtId: 'bd-101', customerId: 'c1', amount: 100, status: ' RESTORED ', restoredAt: '2026-11-01' }]);
  assert.equal(entry.badDebtId, 'BD-101');
  assert.equal(entry.status, 'restored');
  assert.equal(B.badDebtSummary([entry]).activeTotal, 0);
});

test('11 bad-debt duplicate month snapshot stamps the bill once', () => {
  const cust = { id: 'c1', archived: true, bills: [{ month: '2026-08' }] };
  const w = B.writeOffBadDebt([], cust,
    [{ month: '2026-08', balanceDue: 100 }, { month: '2026-08', balanceDue: 100 }], { date: '2026-12-01' });
  assert.equal(w.entry.amount, 100);
  assert.equal(w.entry.bills.length, 1);
  assert.equal(w.customer.bills[0].badDebtWriteOffAmount, 100);
});

test('12 bad-debt restore share consumed once across duplicate bill rows', () => {
  const entries = [{ badDebtId: 'BD-101', customerId: 'c1', amount: 100, bills: [{ month: '2026-08', amount: 100 }], status: 'written-off', writeOffReason: 'gone' }];
  const cust = { id: 'c1', bills: [
    { month: '2026-08', badDebtWriteOffAmount: 100 },
    { month: '2026-08', badDebtWriteOffAmount: 100 }] };
  const r = B.restoreBadDebt(entries, cust, { date: '2026-12-02' });
  assert.equal(r.restoredAmount, 100);
  assert.equal(r.customer.bills[0].badDebtWriteOffAmount, 0);
  assert.equal(r.customer.bills[1].badDebtWriteOffAmount, 100);
});

test('13 bad-debt customerNumber plain integer and absurd next id ignored', () => {
  const mk = (customerNumber) => B.sanitizeBadDebts([{ badDebtId: 'BD-101', customerId: 'c1', customerNumber, amount: 100 }])[0].customerNumber;
  assert.equal(mk('۷۶'), 76);
  assert.equal(mk(true), null);
  assert.equal(mk('0x10'), null);
  assert.equal(B.nextBadDebtId([{ badDebtId: 'BD-99999999999999999999' }]), 'BD-101');
});

test('14 bad-debt Urdu month/date read, bidi reason cleaned', () => {
  const cust = { id: 'c1', archived: true, bills: [{ month: '۲۰۲۶-۰۸' }] };
  const w = B.writeOffBadDebt([], cust, [{ month: ' ۲۰۲۶-۰۸ ', balanceDue: '۱۰۰' }],
    { date: '۲۰۲۶-۱۲-۰۱', reason: 'gone\u202E' });
  assert.equal(w.entry.amount, 100);
  assert.equal(w.entry.bills[0].month, '2026-08');
  assert.equal(w.entry.writeOffDate, '2026-12-01');
  assert.equal(w.entry.writeOffReason, 'gone');
});

test('15 at-risk numeric id joins signals, duplicate once, archived excluded', () => {
  const view = R.buildAtRiskList({
    customers: [{ id: 76, name: 'Fake' }, { id: '76', name: 'Dupe' }, { id: 'C2', name: 'Arch', archived: true }],
    satisfactionNotes: [{ customerId: '76', rating: 'unhappy' }, { customerId: 'C2', rating: 'unhappy' }],
    today: '2026-12-01',
  });
  assert.deepEqual(view.rows.map((r) => r.customerId), ['76']);
});

test('16 at-risk lateness: Urdu days count, null/blank/bool/hex never fake on-time', () => {
  const view = R.buildAtRiskList({
    customers: [{ id: 'C1', name: 'Fake' }],
    paymentLateness: [{ customerId: 'C1', latenessDays: [null, '', true, '0x10', '۱۲', '۱۴'] }],
    today: '2026-12-01',
  });
  assert.equal(view.rows.length, 1);
  assert.match(view.rows[0].signals[0].detail, /12 days, 14 days/);
});

test('17 at-risk thresholds: Urdu integer in, bool/hex fall back to defaults', () => {
  assert.deepEqual(R.normalizeAtRiskThresholds({ lateDays: true, gapDays: '0x10', recentMonths: '۲' }),
    { lateDays: 7, recentMonths: 2, minLateMonths: 2, gapDays: 60 });
});

test('18 at-risk repeat duplicate keeps max count, unhappy rating case-insensitive', () => {
  const view = R.buildAtRiskList({
    customers: [{ id: 'C1', name: 'Fake' }],
    repeatFaults: [{ customerId: 'C1', count: 2 }, { customerId: 'C1', count: 9 }],
    satisfactionNotes: [{ customerId: 'C1', rating: ' Unhappy ' }],
    today: '2026-12-01',
  });
  assert.equal(view.rows[0].signalCount, 2);
  assert.match(view.rows[0].signals[0].detail, /^9 tickets/);
});

test('19 at-risk Urdu activity date and bidi-clean name/mohalla fallback', () => {
  const view = R.buildAtRiskList({
    customers: [{ id: 'C1', name: 'Fake\u202E', mohalla: {}, area: 'Fake Area' }],
    lastActivity: [{ customerId: 'C1', lastDate: '۲۰۲۶-۰۸-۰۱' }],
    today: '۲۰۲۶-۱۲-۰۱',
  });
  assert.equal(view.rows.length, 1);
  assert.equal(view.rows[0].customerName, 'Fake');
  assert.equal(view.rows[0].mohalla, 'Fake Area');
  assert.equal(view.today, '2026-12-01');
});

test('20 at-risk CSV formula defused, HTML quote escaped, corrupt rows safe', () => {
  const csv = R.atRiskCsv({ rows: [{ customerId: 'C1', customerName: '=evil', mohalla: '@x', signalCount: 1, signals: [{ label: 'L', detail: 'd' }] }] });
  assert.match(csv, /'=evil,'@x/);
  assert.doesNotMatch(R.atRiskSummaryText({ rows: [{ signalCount: 'x' }] }), /NaN|x signals/);
  assert.match(R.atRiskCsv({ rows: [{ customerId: 'C1' }] }), /C1,,,0,/);
  const html = R.atRiskHtml({ rows: [{ customerId: "C'1", customerName: "O'Brien", mohalla: '', signalCount: 1, signals: [{ label: 'L', detail: 'd' }] }] });
  assert.match(html, /O&#39;Brien/);
});
