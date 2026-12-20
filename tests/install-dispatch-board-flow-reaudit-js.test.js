// Installation dispatch-queue / field-dispatch-board / field-day-flow
// re-audit pins (pattern-fake data only, no real customer data).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDispatchTicket, groupQueueByMohalla, dispatchJobMatchesMohalla,
  attachConnectionRecords, attachPartsNotes, dispatchQueueSummary,
  dispatchQueueSummaryText, completeVisitFromQueue, dispatchQueueHtml
} from '../dispatch-queue.js';
import { buildFieldDispatchBoard, buildZoneDispatchSummary, buildZoneDispatchUrl } from '../field-dispatch-board.js';
import { buildFieldDayFlow, preserveFieldDayView, restoreFieldDayView } from '../field-day-flow.js';

const base = { id: 'T-001', customerId: 'CUST-001', customerName: 'Fake One', category: 'no_connection', priority: 'high', status: 'open', reportedDate: '2026-12-01', mohalla: 'Bani', assignee: 'Worker A' };
const cust = { id: 'CUST-001', name: 'Fake One', mohalla: 'BARRIAN', zone: '', archived: false, bills: [] };
const comp = { id: 'CMP-900', customerId: 'CUST-001', customerName: 'Fake One', zone: 'Barrian', issueCategory: 'Fiber Cut', reportedAt: '2026-12-01T09:00', status: 'Open' };
const tkt = (extra = {}) => ({ id: 'TKT-1', customerId: 'CUST-001', customerName: 'Fake One', faultPreset: 'Fiber Cut', priority: 'Normal', status: 'Open', createdAt: '2026-12-01T09:30', ...extra });

test('1 placeholder customerId is not a dispatch job', () => {
  assert.equal(normalizeDispatchTicket({ ...base, customerId: 'N/A' }), null);
});
test('2 fullwidth resolved/urgent canon, no resurrection to open', () => {
  const t = normalizeDispatchTicket({ ...base, status: 'ｒｅｓｏｌｖｅｄ', priority: 'ｕｒｇｅｎｔ' });
  assert.equal(t.status, 'resolved'); assert.equal(t.priority, 'urgent');
});
test('3 absurd reported years dropped, never guessed', () => {
  assert.equal(normalizeDispatchTicket({ ...base, reportedDate: '0001-01-01' }).reportedDate, null);
  assert.equal(normalizeDispatchTicket({ ...base, reportedDate: '9999-01-01' }).reportedDate, null);
});
test('4 mohallaKey case/space variants group and filter as one', () => {
  const g = groupQueueByMohalla([{ ...base, mohallaKey: ' BANI ' }, { ...base, id: 'T-002', mohallaKey: 'bani' }]);
  assert.equal(g.length, 1); assert.equal(g[0].jobs.length, 2);
  assert.equal(dispatchJobMatchesMohalla({ mohalla: '', mohallaKey: ' BANI ' }, '', 'bani'), true);
});
test('5 connection canonical-id join, placeholder record never overwrites good', () => {
  const att = attachConnectionRecords([{ ...base }], [
    { customerId: 'cust 1', oltId: 'OLT-1', onuSerial: 'ONU1' },
    { customerId: 'CUST-001', oltId: 'N/A', onuSerial: '-' }]);
  assert.equal(att[0].connection.oltId, 'OLT-1');
});
test('6 parts placeholder dropped, ticket-id variant joins', () => {
  const pn = attachPartsNotes([{ ...base }], [{ ticketId: 't 1', note: 'N/A' }, { ticketId: 'T001', note: 'Patch cord' }]);
  assert.equal(pn[0].partsNote, 'Patch cord');
});
test('7 summary counts real jobs only, urgent capped at total', () => {
  const sum = dispatchQueueSummary([{ ...base, priority: 'URGENT' }, null, 'x', { ...base }, { priority: 'bogus' }]);
  assert.equal(sum.total, 2); assert.equal(sum.byPriority.urgent, 1);
  assert.match(dispatchQueueSummaryText({ total: 1, byPriority: { urgent: 99 } }), /1 urgent/);
});
test('8 completeVisit id variant works; html bidi stripped, waiting capped', () => {
  assert.equal(completeVisitFromQueue([base], 't 1')[0].status, 'resolved');
  const html = dispatchQueueHtml([{ ...base, customerName: '‮Fake', waitingDays: 999999999 }]);
  assert.doesNotMatch(html, /‮|999999999/);
});
test('9 covered complaint id variant not double-counted on board', () => {
  const b = buildFieldDispatchBoard({ customers: [cust] }, { complaints: [{ ...comp, id: 'cmp-900' }], tickets: [tkt({ complaintId: 'CMP-900' })] });
  assert.equal(b.totalOpen, 1); assert.equal(b.counts.ticket, 1); assert.equal(b.counts.complaint, 0);
});
test('10 archived string customer is not dispatched', () => {
  const b = buildFieldDispatchBoard({ customers: [{ ...cust, archived: 'true' }] }, { complaints: [comp] });
  assert.equal(b.totalOpen, 0);
});
test('11 board customer canonical-id join routes to the zone', () => {
  const b = buildFieldDispatchBoard({ customers: [cust] }, { tickets: [tkt({ id: 'TKT-2', customerId: 'cust 1', customerName: '' })] });
  assert.equal(b.zones[0].key, 'barrian'); assert.equal(b.zones[0].items[0].customerId, 'CUST-001');
});
test('12 board dedupes item id variants', () => {
  const b = buildFieldDispatchBoard({ customers: [cust] }, { tickets: [tkt({ id: 'TKT-003' }), tkt({ id: 'tkt 3' })] });
  assert.equal(b.totalOpen, 1);
});
test('13 zone summary: placeholder heading/title fallback, ghost+duplicate excluded', () => {
  const s = buildZoneDispatchSummary({ label: 'N/A', items: [
    { type: 'ticket', id: 'TKT-1', title: '', detail: '' },
    { type: 'ticket', id: 'tkt 1', title: 'Fake One', detail: '' },
    { type: 'bogus', id: 'X1', title: 'Ghost', detail: '' }] });
  assert.match(s, /Area not set/); assert.match(s, /\(1\)/); assert.doesNotMatch(s, /Ghost/);
  assert.doesNotMatch(s, /•\s*(\n|$)/);
});
test('14 whatsapp fullwidth phone direct, forged stale summary rebuilt', () => {
  const url = buildZoneDispatchUrl({ label: 'BARRIAN', summary: 'FORGED', items: [{ type: 'ticket', id: 'TKT-1', title: 'Fake One', detail: '' }] }, '０３００１２３４５６７');
  assert.ok(url.startsWith('https://wa.me/923001234567'));
  assert.doesNotMatch(decodeURIComponent(url), /FORGED/);
});
test('15 collected/pending stops clamped to total stops', () => {
  const f = buildFieldDayFlow({ routeData: { totalStops: 5, collectedStops: 99, pendingStops: 99 } });
  assert.equal(f.route.collectedStops, 5); assert.equal(f.route.pendingStops, 5);
});
test('16 absurd amounts and counts capped', () => {
  const f = buildFieldDayFlow({ routeData: { totalStops: 1e15, totalDue: 1e15 }, handover: { expectedCash: 1e15, receiptCount: 1e15 } });
  assert.ok(f.route.totalDue <= 100000000 && f.handover.expectedCash <= 100000000 && f.route.totalStops <= 100000);
});
test('17 roundStatus fullwidth completed; unknown status whitelisted', () => {
  assert.equal(buildFieldDayFlow({ routeData: { roundStatus: 'ｃｏｍｐｌｅｔｅｄ' } }).nextAction, 'Open cash handover');
  assert.equal(buildFieldDayFlow({ routeData: { roundStatus: 'HACKED<script>' } }).route.roundStatus, 'NOT_STARTED');
});
test('18 promised fullwidth outcome and amount counted', () => {
  const f = buildFieldDayFlow({ routeData: { stops: [{ outcome: 'ｐｒｏｍｉｓｅｄ', promiseAmount: '１５００' }] } });
  assert.equal(f.promised.stops, 1); assert.equal(f.promised.amount, 1500);
});
test('19 view separator variants, placeholder sector, restore case variant', () => {
  const v = preserveFieldDayView({ sector: 'N/A', sortBy: 'due_high', filterTab: 'not-home' });
  assert.deepEqual(v, { sector: 'All', sortBy: 'due-high', query: '', filterTab: 'not_home' });
  assert.equal(restoreFieldDayView({ sector: 'bani' }, ['BANI', 'Barrian']).sector, 'BANI');
});
test('20 Urdu-digit flow date accepted, absurd year dropped, handover string true', () => {
  const f = buildFieldDayFlow({ routeData: { date: '۲۰۲۶-۱۲-۲۰', roundStatus: 'COMPLETED' }, handoverRecorded: 'true' });
  assert.equal(f.date, '2026-12-20'); assert.equal(f.handoverRecorded, true);
  assert.equal(buildFieldDayFlow({ routeData: { date: '9999-01-01' } }).date, '');
});
