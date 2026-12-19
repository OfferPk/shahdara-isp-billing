// Customers mohalla-year/dormant/post-repair JS batch pins (pattern-fake data only).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../mohalla-year-comparison.js';
import * as D from '../dormant-checkin.js';
import * as P from '../post-repair-checkin.js';

const NOW = new Date('2026-10-29T12:00:00Z');

test('M1 Urdu-digit year and figure fold to plain digits', () => {
  assert.equal(M.validMohallaYearComparisonYear('۲۰۲۵'), 2025);
  assert.equal(M.normalizeMohallaYearFigure('۵۵'), 55);
});
test('M2 placeholder id or mohalla record is refused', () => {
  assert.equal(M.normalizeMohallaYearFigureRecord({ id: 'n/a', mohalla: 'Mohalla A', year: 2025, figures: { customers: 1 } }), null);
  assert.equal(M.normalizeMohallaYearFigureRecord({ id: 'MY-1', mohalla: 'unknown', year: 2025, figures: { customers: 1 } }), null);
});
test('M3 mohalla case variant is one mohalla for dedupe and find', () => {
  const list = M.normalizeMohallaYearFigureRecordList([
    { id: 'A', mohalla: 'Mohalla A', year: 2025, figures: { customers: 1 } },
    { id: 'B', mohalla: ' mohalla a ', year: 2025, figures: { customers: 2 } },
  ]);
  assert.equal(list.length, 1);
  assert.equal(M.findMohallaYearFigureRecord(list, 'mohalla a', 2025).id, 'A');
});
test('M4 damaged or prototype-named view lookup never invents a mohalla', () => {
  const view = M.buildMohallaYearComparison([{ id: 'A', mohalla: 'Mohalla A', year: 2025, figures: { customers: 1 } }], []);
  assert.equal(M.mohallaYearComparisonForMohallaHtml(view, 'toString'), '<p>No figure for this mohalla.</p>');
  assert.equal(typeof M.mohallaYearComparisonSummaryText({ years: [2025] }), 'string');
});
test('M5 figure beyond safe integer is refused, never rounded', () => {
  assert.equal(M.normalizeMohallaYearFigure('99999999999999999999'), undefined);
  assert.equal(M.normalizeMohallaYearFigure(1e20), undefined);
});
test('M6 CSV formula mohalla is guarded', () => {
  const view = M.buildMohallaYearComparison([{ id: 'A', mohalla: '=2+2', year: 2025, figures: { customers: 1 } }], []);
  assert.ok(M.mohallaYearComparisonCsv(view).includes("'=2+2"));
});
test('M7 invalid figure text reads as no figure', () => {
  assert.equal(M.mohallaYearFigureText('collections', -5), 'No figure for this year');
  assert.equal(M.mohallaYearFigureText('collections', 'abc'), 'No figure for this year');
  assert.equal(M.mohallaYearFigureText('collections', 12.5), 'No figure for this year');
});
test('D1 silence days strict decimal with Urdu fold', () => {
  assert.equal(D.normalizeDormantSettings({ silenceDays: '0x1e' }).silenceDays, 90);
  assert.equal(D.normalizeDormantSettings({ silenceDays: '1e2' }).silenceDays, 90);
  assert.equal(D.normalizeDormantSettings({ silenceDays: true }).silenceDays, 90);
  assert.equal(D.normalizeDormantSettings({ silenceDays: '۳۰' }).silenceDays, 30);
});
test('D2 placeholder id or customer record is refused', () => {
  assert.equal(D.normalizeDormantCustomer({ id: '-', customerId: 'Cust A' }), null);
  assert.equal(D.normalizeDormantCustomer({ id: 'DC-1', customerId: 'not set' }), null);
});
test('D3 stored list dedupes duplicate id and same customer once', () => {
  assert.equal(D.normalizeDormantCustomerList([
    { id: 'DC-1', customerId: 'Cust A', paidUp: true },
    { id: 'DC-1', customerId: 'Cust B', paidUp: true },
    { id: 'DC-2', customerId: 'cust a', paidUp: true },
  ]).length, 1);
});
test('D4 Urdu-digit date folds and year 0000 is refused', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'DC-1', customerId: 'Cust A', contactDate: '۲۰۲۶-۰۶-۰۱' }).contactDate, '2026-06-01');
  assert.equal(D.normalizeDormantCustomer({ id: 'DC-1', customerId: 'Cust A', contactDate: '0000-01-01' }).contactDate, '');
});
test('D5 stored paidUp spelling folds, false string stays false', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'DC-1', customerId: 'Cust A', paidUp: 'true' }).paidUp, true);
  assert.equal(D.normalizeDormantCustomer({ id: 'DC-1', customerId: 'Cust A', paidUp: 'false' }).paidUp, false);
});
test('D6 CSV formula customer is guarded', () => {
  const csv = D.dormantCheckinCsv([{ id: 'DC-1', customerId: '=cmd', mohalla: 'Mohalla A', paidUp: true, contactDate: '2026-06-01' }], { silenceDays: 90 }, '2026-11-04');
  assert.ok(csv.includes("'=cmd"));
});
test('D7 marking contacted never moves contact date backwards', () => {
  const next = D.markDormantContacted([{ id: 'DC-1', customerId: 'Cust A', paidUp: true, contactDate: '2026-10-01' }], 'DC-1', '2026-06-01');
  assert.equal(next[0].contactDate, '2026-10-01');
});
test('P1 impossible calendar datetime is refused', () => {
  assert.equal(P.parsePktDateTimeMs('2026-02-30T11:00'), null);
  assert.equal(P.parsePktDateTimeMs('2026-02-29T11:00'), null);
  assert.equal(P.parsePktDateTimeMs('0000-01-01T11:00'), null);
});
test('P2 Urdu-digit resolvedAt queues with canonical output', () => {
  const queue = P.buildPostRepairCheckinQueue([{ id: 'CMP-1', customerId: 'c1', status: 'Resolved', resolvedAt: '۲۰۲۶-۱۰-۲۸T۱۱:۰۰', followUpSentAt: null }], NOW);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].resolvedAt, '2026-10-28T11:00');
});
test('P3 stored status spelling folds to Resolved', () => {
  assert.equal(P.buildPostRepairCheckinQueue([{ id: 'CMP-1', customerId: 'c1', status: ' resolved ', resolvedAt: '2026-10-28T11:00', followUpSentAt: null }], NOW).length, 1);
});
test('P4 duplicate complaint id queues once', () => {
  assert.equal(P.buildPostRepairCheckinQueue([
    { id: 'CMP-1', customerId: 'c1', status: 'Resolved', resolvedAt: '2026-10-28T11:00', followUpSentAt: null },
    { id: 'cmp-1', customerId: 'c2', status: 'Resolved', resolvedAt: '2026-10-28T11:00', followUpSentAt: null },
  ], NOW).length, 1);
});
test('P5 placeholder and area-outage customers never queue', () => {
  assert.equal(P.buildPostRepairCheckinQueue([
    { id: 'CMP-1', customerId: 'n/a', status: 'Resolved', resolvedAt: '2026-10-28T11:00', followUpSentAt: null },
    { id: 'CMP-2', customerId: ' area_outage ', status: 'Resolved', resolvedAt: '2026-10-28T11:00', followUpSentAt: null },
  ], NOW).length, 0);
});
test('P6 junk follow-up stamp is still pending', () => {
  assert.equal(P.isPostRepairCheckinPending({ followUpSentAt: '  ' }), true);
  assert.equal(P.isPostRepairCheckinPending({ followUpSentAt: 'n/a' }), true);
  assert.equal(P.isPostRepairCheckinPending({ followUpSentAt: '2026-10-29T10:00' }), false);
});
