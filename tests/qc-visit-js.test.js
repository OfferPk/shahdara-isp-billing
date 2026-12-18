import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validRepeatVisitDate, normalizeRepeatVisitList, addRepeatVisitFollowup,
  repeatVisitSorted, repeatVisitCountsForPeriod, flaggedRepeatVisitCustomers,
  repeatVisitText, repeatVisitCsv,
} from '../repeat-visit.js';
import {
  validVisitAcknowledgementDate, normalizeVisitAcknowledgementList,
  addVisitAcknowledgementFollowup, visitAcknowledgementStatus,
  visitsWithoutAcknowledgement, visitAcknowledgementText, visitAcknowledgementCsv,
} from '../visit-acknowledgement.js';
import {
  validVisitLogDate, normalizeVisitLogEntry, normalizeVisitLog,
  appendVisitLogEntry, dateStringDaysAgo, pruneVisitLogEntries,
  recordVisitLogEntry, visitHistoryDateOptionsHtml, visitHistoryDayHtml,
} from '../route-visit-history.js';

// Pattern-fake data only.
const rv = (o = {}) => ({
  id: 'RV-1', customer: 'Customer A', periodFrom: '2026-12-01', periodTo: '2026-12-18',
  visitsCounted: 3, reasons: ['Signal weak'], nextStep: 'Check drop cable',
  dateNoted: '2026-12-18', ...o,
});
const va = (o = {}) => ({
  id: 'VA-1', visitRef: 'V-12', customer: 'Customer A', date: '2026-12-18',
  acknowledged: true, note: 'Work agreed', ...o,
});
const he = (o = {}) => ({
  date: '2026-12-18', customerId: 'C-1', customerNumber: 12, customerName: 'Customer A',
  outcome: 'paid', note: '', timestamp: '2026-12-18T10:30:00.000Z', ...o,
});

test('1 repeat: Urdu-digit dates fold, year 0000 refused, stored folded', () => {
  assert.equal(validRepeatVisitDate('۲۰۲۶-۱۲-۱۸'), true);
  assert.equal(validRepeatVisitDate('0000-01-01'), false);
  const [entry] = normalizeRepeatVisitList([rv({ periodFrom: '۲۰۲۶-۱۲-۰۱', dateNoted: '۲۰۲۶-۱۲-۱۸' })]);
  assert.equal(entry.periodFrom, '2026-12-01');
  assert.equal(entry.dateNoted, '2026-12-18');
});

test('2 repeat: customer identity folds whitespace/bidi, one note per period', () => {
  assert.equal(normalizeRepeatVisitList([rv(), rv({ id: 'RV-2', customer: 'Customer  A' })]).length, 1);
  assert.equal(normalizeRepeatVisitList([rv({ customer: 'Cus\u202etomer A' })])[0].customer, 'Cus tomer A');
});

test('3 repeat: deleted/archived notes and visit rows never count', () => {
  assert.equal(normalizeRepeatVisitList([rv({ deleted: true }), rv({ id: 'RV-2', customer: 'B', status: 'archived' })]).length, 0);
  const counts = repeatVisitCountsForPeriod([
    { customer: 'Customer A', date: '2026-12-02' },
    { customer: 'Customer A', date: '2026-12-03', deleted: true },
  ], '2026-12-01', '2026-12-18');
  assert.deepEqual(counts, [{ customer: 'Customer A', count: 1 }]);
});

test('4 repeat: impossible visitsCounted refused, string still refused', () => {
  assert.equal(normalizeRepeatVisitList([rv({ visitsCounted: 1000000000 })]).length, 0);
  assert.equal(normalizeRepeatVisitList([rv({ visitsCounted: '3' })]).length, 0);
  assert.equal(normalizeRepeatVisitList([rv({ visitsCounted: true })]).length, 0);
});

test('5 repeat: reasons dedupe folded; follow-ups dedupe, sort, never predate the note', () => {
  const [entry] = normalizeRepeatVisitList([rv({
    reasons: ['Signal weak', 'signal  weak', '\u0007Signal weak'],
    followups: [
      { date: '2026-12-18', note: 'Called' },
      { date: '2026-12-18', note: 'called' },
      { date: '2026-12-01', note: 'Too early' },
    ],
  })]);
  assert.deepEqual(entry.reasons, ['Signal weak']);
  assert.deepEqual(entry.followups, [{ date: '2026-12-18', note: 'Called' }]);
  const once = addRepeatVisitFollowup([rv()], 'RV-1', '2026-12-18', 'Called');
  assert.equal(addRepeatVisitFollowup(once, 'RV-1', '2026-12-18', 'Called')[0].followups.length, 1);
});

test('6 repeat: same visit row twice is one visit; threshold below 2 never flags one visit', () => {
  const rows = [
    { customer: 'Customer  A', date: '2026-12-02' },
    { customer: 'customer a', date: '2026-12-02' },
  ];
  assert.deepEqual(flaggedRepeatVisitCustomers(rows, '2026-12-01', '2026-12-18'), []);
  assert.deepEqual(flaggedRepeatVisitCustomers(rows, '2026-12-01', '2026-12-18', 1), []);
  const two = [...rows, { customer: 'Customer A', date: '2026-12-03' }];
  assert.deepEqual(flaggedRepeatVisitCustomers(two, '2026-12-01', '2026-12-18'),
    [{ customer: 'Customer A', count: 2 }]);
});

test('7 repeat: CSV formula cells open as text; dots-only step refused; sort folds case', () => {
  assert.match(repeatVisitCsv([rv({ customer: '=2+2' })]), /"'=2\+2"/);
  assert.equal(repeatVisitText(rv({ nextStep: '...' })), 'No repeat-visit customer note recorded.');
  const sorted = repeatVisitSorted([
    rv({ id: '1', customer: 'ali' }),
    rv({ id: '2', customer: 'Babar', periodFrom: '2026-11-01', periodTo: '2026-11-30' }),
  ]);
  assert.deepEqual(sorted.map((x) => x.customer), ['ali', 'Babar']);
});

test('8 ack: Urdu-digit dates fold, year 0000 refused', () => {
  assert.equal(validVisitAcknowledgementDate('۲۰۲۶-۱۲-۱۸'), true);
  assert.equal(validVisitAcknowledgementDate('0000-01-01'), false);
  assert.equal(normalizeVisitAcknowledgementList([va({ date: '۲۰۲۶-۱۲-۱۸' })])[0].date, '2026-12-18');
});

test('9 ack: visitRef identity folds Urdu digits/whitespace for duplicate and status', () => {
  assert.equal(normalizeVisitAcknowledgementList([va(), va({ id: 'VA-2', visitRef: 'V-۱۲' })]).length, 1);
  assert.deepEqual(visitAcknowledgementStatus([va({ visitRef: 'V 12' })], 'V  12'),
    { visitRef: 'V 12', status: 'acknowledged' });
  assert.deepEqual(visitsWithoutAcknowledgement([va()], ['V-۱۲', 'V-12']), []);
});

test('10 ack: haan/nahi words accepted, number 1 still refused', () => {
  assert.equal(normalizeVisitAcknowledgementList([va({ acknowledged: 'haan' })])[0].acknowledged, true);
  assert.equal(normalizeVisitAcknowledgementList([va({ acknowledged: 'نہیں' })])[0].acknowledged, false);
  assert.equal(normalizeVisitAcknowledgementList([va({ acknowledged: 1 })]).length, 0);
});

test('11 ack: deleted/archived note leaves the visit in exceptions', () => {
  assert.deepEqual(visitsWithoutAcknowledgement([va({ deleted: true })], ['V-12']),
    [{ visitRef: 'V-12', status: 'no note recorded' }]);
  assert.equal(normalizeVisitAcknowledgementList([va({ archived: 'yes' })]).length, 0);
});

test('12 ack: follow-ups dedupe and never predate the visit', () => {
  const once = addVisitAcknowledgementFollowup([va()], 'VA-1', '2026-12-18', 'Called');
  assert.equal(addVisitAcknowledgementFollowup(once, 'VA-1', '2026-12-18', 'called')[0].followups.length, 1);
  assert.equal(addVisitAcknowledgementFollowup([va()], 'VA-1', '2026-12-01', 'Early')[0].followups.length, 0);
});

test('13 ack: CSV formula cells open as text; dots-only note refused', () => {
  assert.match(visitAcknowledgementCsv([va({ customer: '@SUM(A1)' })]), /"'@SUM\(A1\)"/);
  assert.equal(visitAcknowledgementText(va({ note: '...' })), 'No visit acknowledgement note recorded.');
});

test('14 history: Urdu-digit date folds; outcome spaces/hyphens fold, pending still refused', () => {
  assert.equal(validVisitLogDate('۲۰۲۶-۱۲-۱۸'), true);
  assert.equal(validVisitLogDate('0000-01-01'), false);
  assert.equal(normalizeVisitLogEntry(he({ outcome: 'not home' })).outcome, 'not_home');
  assert.equal(normalizeVisitLogEntry(he({ outcome: 'call-later' })).outcome, 'call_later');
  assert.equal(normalizeVisitLogEntry(he({ outcome: 'pending' })), null);
  assert.equal(normalizeVisitLogEntry(he({ date: '۲۰۲۶-۱۲-۱۸' })).date, '2026-12-18');
});

test('15 history: customerId/number strict, Urdu digits fold, junk never renders', () => {
  assert.equal(normalizeVisitLogEntry(he({ customerId: 123 })).customerId, '123');
  assert.equal(normalizeVisitLogEntry(he({ customerId: true })), null);
  for (const bad of [true, [1, 2], { x: 1 }, -3, 1.5, '12A']) {
    assert.equal(normalizeVisitLogEntry(he({ customerNumber: bad })).customerNumber, '');
  }
  assert.equal(normalizeVisitLogEntry(he({ customerNumber: '۰۱۲' })).customerNumber, '12');
});

test('16 history: impossible or far-away timestamp dropped, local time shown', () => {
  assert.equal(normalizeVisitLogEntry(he({ timestamp: '2026-12-18T25:99:00Z' })).timestamp, '');
  assert.equal(normalizeVisitLogEntry(he({ timestamp: '2020-01-01T10:30:00Z' })).timestamp, '');
  const html = visitHistoryDayHtml([he()], '2026-12-18');
  const local = new Date('2026-12-18T10:30:00.000Z');
  const pad = (n) => String(n).padStart(2, '0');
  assert.match(html, new RegExp(`${pad(local.getHours())}:${pad(local.getMinutes())}`));
});

test('17 history: append refuses a duplicate id, drops junk/deleted rows, invalid append is identity', () => {
  assert.equal(normalizeVisitLog([he({ id: 'x' }), he({ id: 'y', deleted: true })]).length, 1);
  assert.equal(appendVisitLogEntry([{ junk: 1 }, he({ id: 'x' })], he({ id: 'x' })).length, 1);
  assert.equal(appendVisitLogEntry([he({ id: 'x' })], he({ id: 'y' })).length, 2);
  const base = [he({ id: 'x' })];
  assert.equal(appendVisitLogEntry(base, he({ outcome: 'pending' })), base);
});

test('18 history: prune window strict, future entries outside it, record refuses future/dup id', () => {
  assert.equal(pruneVisitLogEntries([he()], '2026-12-18', 0).length, 1);
  assert.equal(pruneVisitLogEntries([he()], '2026-12-18', true).length, 1);
  assert.equal(pruneVisitLogEntries([he({ date: '2030-01-01' })], '2026-12-18').length, 0);
  const store = { v: null, getItem() { return this.v; }, setItem(k, val) { this.v = val; } };
  assert.equal(recordVisitLogEntry(store, he({ date: '2026-12-19' }), '2026-12-18'), null);
  const first = recordVisitLogEntry(store, he({ id: 'x' }), '2026-12-18');
  assert.equal(first.id, 'x');
  assert.equal(recordVisitLogEntry(store, he({ id: 'x' }), '2026-12-18'), null);
});

test('19 history: days-ago arithmetic never prints NaN or a short year', () => {
  assert.equal(dateStringDaysAgo('2026-12-18', 1e12), '');
  assert.equal(dateStringDaysAgo('2026-12-18', 1.5), '');
  assert.equal(dateStringDaysAgo('0100-01-01', 2), '0099-12-30');
  assert.equal(dateStringDaysAgo('۲۰۲۶-۱۲-۱۸', 1), '2026-12-17');
});

test('20 history: date options dedupe/sort/include selected; bad nameFor falls back', () => {
  const dup = visitHistoryDateOptionsHtml(['2026-12-18', '2026-12-18'], '2026-12-18');
  assert.equal((dup.match(/<option/g) || []).length, 1);
  const withSelected = visitHistoryDateOptionsHtml(['2026-12-18'], '2026-12-19');
  assert.match(withSelected, /value="2026-12-19" selected/);
  for (const nameFor of [() => { throw new Error('x'); }, () => ({}), () => '   ']) {
    assert.match(visitHistoryDayHtml([he()], '2026-12-18', nameFor), /Customer A/);
  }
});
