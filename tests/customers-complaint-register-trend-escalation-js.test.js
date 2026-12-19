// Customers next20: complaint register / category trend / escalation-owner
// damaged-record guards. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../complaint-register.js';
import * as T from '../complaint-category-trend.js';
import * as E from '../complaint-escalation-owner.js';

const base = (o = {}) => ({ id: 'CMP-101', customerId: 'c1', customerName: 'Test Customer 11', zone: 'Barrian', issueCategory: 'Fiber Cut', reportedAt: '2026-10-28T10:00', resolvedAt: '', downtimeHours: null, downtimeManual: false, status: 'Open', resolutionNote: '', createdAt: '', ...o });

test('R1 dup id dedupe', () => {
const r = R.sanitizeComplaintsWithReport([base(), base({ customerName: 'Second' })]);
assert.ok(r.list.length === 1 && r.list[0].customerName === 'Test Customer 11' && r.dropped.length === 1);
});

test('R2 downtime fake zero', () => {
const s = (v) => R.sanitizeComplaints([base({ downtimeHours: v })])[0].downtimeHours;
assert.ok(s(null) === null && s('') === null && s(true) === null && s([]) === null && s('۴.۵') === 4.5 && s(0) === 0);
});

test('R3 canonical fold', () => {
const c = R.sanitizeComplaints([base({ status: ' resolved ', issueCategory: 'fiber  cut', priority: 'urgent' })])[0];
assert.ok(c.status === 'Resolved' && c.issueCategory === 'Fiber Cut' && c.priority === 'Urgent');
});

test('R4 impossible datetime', () => {
const c = R.sanitizeComplaints([base({ reportedAt: '2026-02-31T10:00', resolvedAt: '2026-10-28T25:99', followUpSentAt: '2026-13-01T10:00' })])[0];
assert.ok(c.reportedAt === '' && c.resolvedAt === '' && c.followUpSentAt === null);
});

test('R5 placeholder customer', () => {
const a = R.sanitizeComplaints([base({ customerId: { x: 1 }, customerName: 'N/A', zone: 'not set' })])[0];
  const b = R.sanitizeComplaints([base({ customerId: 123 })])[0];
  const c = R.sanitizeComplaints([base({ customerId: 'N/A' })])[0];
assert.ok(a.customerId === null && a.customerName === '' && a.zone === '' && b.customerId === '123' && c.customerId === null);
});

test('R6 manual/stamp fold', () => {
const c = R.sanitizeComplaints([base({ downtimeManual: 'true', resolvedViaTicketId: 'tkt-123', syncReopenGuard: 'tkt-123@2026-10-28T12:00' })])[0];
assert.ok(c.downtimeManual === true && c.resolvedViaTicketId === 'TKT-123' && c.syncReopenGuard === 'TKT-123@2026-10-28T12:00');
});

test('R7 next id alias', () => {
  assert.ok(R.nextComplaintId([{ id: ' cmp-150 ' }, { id: 'CMP-۱۵۱' }]) === 'CMP-152');
});

test('R8 counter urdu', () => {
const store = { getItem: () => '۱۵۱', setItem: () => {} };
assert.ok(R.readComplaintCounter(store) === 151);
});

test('R9 downtime math/format', () => {
  assert.ok(R.computeDowntimeHours('2026-02-31T10:00', '2026-03-01T10:00') === null &&
  R.formatDowntimeHours(-5) === 'Not resolved yet' &&
  R.formatDowntimeHours(true) === 'Not resolved yet' &&
  R.formatDowntimeHours('۴.۵') === '4.5 h' &&
  R.formatDowntimeHours(0) === '0 h');
});

test('R10 summary damaged', () => {
const s = R.buildComplaintSummary([null, base(), base(), base({ id: 'CMP-102', status: 'resolved', downtimeHours: true }), base({ id: 'CMP-103', status: 'Resolved', downtimeHours: -4 })], new Date('2026-10-28T12:00:00'));
assert.ok(s.total === 3 && s.open === 1 && s.resolved === 2 && s.totalDowntime === 0);
});

test('R11 filter guards', () => {
const list = [base(), base({ id: 'CMP-102', customerId: 'c2', reportedAt: '2026-10-02T07:00' })];
assert.ok(R.filterComplaints(list, null).length === 2 &&
    R.filterComplaints(list, { month: '2026-13' }).length === 2 &&
    R.filterComplaints(list, { customer: '‎c1' }).length === 1);
});

test('R12 set/update guards', () => {
const a = R.setComplaintStatus([base()], ' CMP-101 ', 'Resolved', null);
  const b = R.updateComplaint([base({ status: 'Resolved', resolvedAt: '2026-10-28T12:00', downtimeHours: 2 })], 'CMP-101', { downtimeHours: true });
  const c = R.updateComplaint([base()], 'CMP-101', { downtimeHours: '۶' });
assert.ok(a[0].status === 'Resolved' && b[0].downtimeHours === 2 && b[0].downtimeManual === false && c[0].downtimeHours === 6);
});

test('R13 create guards', () => {
const c = R.createComplaint({ customerId: 'N/A', customerName: 'N/A', zone: 'Barrian', issueCategory: 'fiber cut', reportedAt: '2026-02-31T10:00' }, [], new Date('2026-10-28T10:00:00'));
assert.ok(c.issueCategory === 'Fiber Cut' && c.customerId === null && c.customerName === '' && c.reportedAt !== '2026-02-31T10:00');
});

test('R14 label guards', () => {
  assert.ok(R.complaintCustomerLabel(base({ customerName: '   ' })) === 'Unknown customer' &&
  R.complaintCustomerLabel(base({ customerName: 'N/A' })) === 'Unknown customer' &&
  R.complaintCustomerLabel(base({ customerName: { x: 1 } })) === 'Unknown customer' &&
  R.complaintCustomerLabel({ customerId: 'AREA_OUTAGE', zone: 'N/A' }) === 'Area outage');
});

test('R15 zone placeholder', () => {
const z = R.collectComplaintZones({ customers: [{ zone: 'N/A' }, { zone: 'not set' }] }, [{ zone: '‎' }]);
assert.ok(!z.includes('N/A') && !z.includes('not set'));
});

test('T1 category placeholder/alias', () => {
const rows = [
    { category: 'N/A', date: '2026-11-01' }, { category: '‎', date: '2026-11-01' },
    { category: 'Billing Issue', date: '2026-11-01' }, { category: 'billing  issue', date: '2026-11-02' },
  ];
  const t = T.complaintCategoryTrend(rows, '2026-11-01', '2026-11-07');
assert.ok(t.total === 2 && t.categories.length === 1 && t.categories[0].count === 2);
});

test('T2 urdu date', () => {
const t = T.complaintCategoryTrend([{ category: 'Billing', date: '۲۰۲۶-۱۱-۰۱' }], '۲۰۲۶-۱۱-۰۱', '۲۰۲۶-۱۱-۰۷');
assert.ok(t && t.total === 1 && t.from === '2026-11-01');
});

test('T3 csv formula', () => {
const csv = T.complaintCategoryTrendCsv(T.complaintCategoryTrend([{ category: '=2+5', date: '2026-11-01' }], '2026-11-01', '2026-11-07'));
assert.ok(csv.includes('"\'=2+5"') && !csv.includes('\n"=2+5"'));
});

test('T4 trendFor guards', () => {
const rows = [{ category: 'Billing Issue', date: '2026-11-01' }];
assert.ok(T.complaintCategoryTrendFor(rows, 'N/A', '2026-11-01', '2026-11-07') === null &&
    T.complaintCategoryTrendFor(rows, 'billing  issue', '2026-11-01', '2026-11-07').count === 1);
});

test('T5 damaged trend', () => {
  assert.ok(typeof T.complaintCategoryTrendText({ from: '2026-11-01', to: '2026-11-07', categories: 'nope' }) === 'string' &&
  typeof T.complaintCategoryTrendHtml({ from: '2026-11-01', to: '2026-11-07', categories: null }) === 'string' &&
  typeof T.complaintCategoryTrendCsv({ from: '2026-11-01', to: '2026-11-07', categories: [null] }) === 'string');
});

test('E1 outcome prototype', () => {
  assert.ok(E.foldComplaintEscalationOwnerOutcome('constructor') === null &&
  E.foldComplaintEscalationOwnerOutcome('toString') === null);
});

test('E2 placeholder note', () => {
const n = { id: 'CE-1', complaintRef: 'CMP-41', escalatedBy: 'Saad', date: '2026-11-05', reason: 'Line drops' };
assert.ok(E.normalizeComplaintEscalationOwnerNote({ ...n, id: 'N/A' }) === null &&
    E.normalizeComplaintEscalationOwnerNote({ ...n, complaintRef: 'not set' }) === null &&
    E.normalizeComplaintEscalationOwnerNote({ ...n, escalatedBy: 'N/A' }) === null &&
    E.normalizeComplaintEscalationOwnerNote({ ...n, reason: 'N/A' }) === null &&
    E.normalizeComplaintEscalationOwnerNote({ ...n, ownerResponse: 'N/A' }).ownerResponse === '');
});

test('E3 outcome alias', () => {
  assert.ok(E.foldComplaintEscalationOwnerOutcome('referred  back') === 'referred back' &&
  E.foldComplaintEscalationOwnerOutcome('referred_back') === 'referred back');
});

test('E4 urdu date/ref alias', () => {
const n = { id: 'CE-1', complaintRef: '‎CMP-41', escalatedBy: 'Saad', date: '۲۰۲۶-۱۱-۰۵', reason: 'Line drops' };
  const clean = E.normalizeComplaintEscalationOwnerNote(n);
assert.ok(clean && clean.date === '2026-11-05' && clean.complaintRef === 'CMP-41');
});

test('E5 csv formula', () => {
const csv = E.complaintEscalationOwnerCsv([{ id: 'CE-1', complaintRef: 'CMP-41', escalatedBy: '=Saad', date: '2026-11-05', reason: '@SUM(1)', ownerResponse: '', outcome: 'open' }]);
assert.ok(csv.includes("'=Saad") && csv.includes("'@SUM(1)"));
});

test('E6 answer guards', () => {
const resolved = [{ id: 'CE-1', complaintRef: 'CMP-41', escalatedBy: 'Saad', date: '2026-11-05', reason: 'Line drops', ownerResponse: 'Done', outcome: 'resolved' }];
  const a = E.answerComplaintEscalationOwnerNote(resolved, 'CE-1', 'New answer', '');
  const b = E.answerComplaintEscalationOwnerNote(resolved, 'CE-1', 'N/A', 'open');
assert.ok(a[0].outcome === 'resolved' && a[0].ownerResponse === 'Done' && b[0].outcome === 'resolved');
});

test('E7 dup id alias', () => {
const n = { id: 'CE-1', complaintRef: 'CMP-41', escalatedBy: 'Saad', date: '2026-11-05', reason: 'Line drops' };
  const list = E.normalizeComplaintEscalationOwnerNoteList([n, { ...n, id: '‎ce-1', reason: 'Other' }]);
assert.ok(list.length === 1);
});
