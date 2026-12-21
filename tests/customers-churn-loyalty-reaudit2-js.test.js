// Customers churn/loyalty re-audit 2 JS batch: 20 verified guards.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMonthlyChurnSummary, churnSummaryText, validChurnDate, validChurnMonth } from '../churn-summary.js';
import {
  sanitizeDisconnectDateTime, sanitizeDisconnectHistory, sanitizeDisconnectReason,
  buildWinBackQueue, buildWinBackOfferText,
} from '../churn-winback.js';
import {
  customerTenure, countComplaintsInMonth, complaintMonthOf,
  buildAtRiskLoyalCustomers, buildLoyaltySummary,
} from '../loyalty-retention.js';

const REF = new Date('2026-12-18T10:00:00Z');
const qc = (over = {}) => ({
  id: 'C-1', customerNumber: 1, name: 'Fake One', phone: '03000000001',
  mohalla: 'Fake Mohalla', archived: true, archivedAt: '2026-12-05T10:00',
  disconnectReason: 'shifted', winBackEligible: true, ...over,
});
const loyal = (over = {}) => ({
  id: 'c1', customerNumber: 7, name: 'Fake One', mohalla: 'Fake Mohalla',
  connectionDate: '2024-01-15', addedOn: '2024-01-15',
  serviceStatus: 'active', archived: false, incidents: [], serviceStatusHistory: [], ...over,
});
const twoComplaints = { complaints: [
  { id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' },
  { id: 'k2', customerId: 'c1', reportedAt: '2026-12-06T10:00' },
] };

// --- churn-summary (7) ---
test('1 churn compound placeholders refused, real compound names kept', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'Unknown Customer', name: 'Fake', joinedDate: '2026-11-01' },
    { id: 'Untitled', name: 'Fake', joinedDate: '2026-11-01' },
    { id: 'C-5', name: 'No name', joinedDate: '2026-12-02' },
    { id: 'C-6', name: 'Noor Ahmed', joinedDate: '2026-12-03' },
  ], atRisk: [
    { customerId: 'unknown person', monthlyAmount: 1000 },
    { customerId: 'C-5', monthlyAmount: 500 },
  ] });
  assert.equal(view.start, 0);
  assert.deepEqual(view.newList.map((r) => r.customerName), ['C-5', 'Noor Ahmed']);
  assert.equal(view.atRiskCount, 1);
});

test('2 churn dot dates/months read, impossible tz offset refused', () => {
  const view = buildMonthlyChurnSummary({ month: '2026.12', customers: [
    { id: 'C-1', name: 'Fake', joinedDate: '2026.12.02', leftDate: '2026.12.20' },
  ] });
  assert.equal(validChurnDate('2026.12.05'), '2026-12-05');
  assert.equal(validChurnMonth('2026-12-05'), '2026-12');
  assert.equal(view.newCustomers, 1);
  assert.equal(view.departed, 1);
  assert.equal(validChurnDate('2026.02.30'), null);
  assert.equal(validChurnDate('2026-12-05T10:00+99:99'), null);
  assert.equal(validChurnDate('2026-12-05T10:00+05:00'), '2026-12-05');
});

test('3 churn bracket/plus/dot ids dedupe once, display shape kept', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: '(7)', name: 'Fake Seven', joinedDate: '2026-12-02' },
    { id: 7, name: 'Fake Seven Again', joinedDate: '2026-12-02' },
    { id: '[C-008]', name: 'Fake Eight', joinedDate: '2026-12-02' },
    { id: 'c.8', name: 'Fake Eight Again', joinedDate: '2026-12-02' },
    { id: '+009', name: 'Fake Nine', joinedDate: '2026-12-02' },
  ], atRisk: [
    { customerId: '(7)', monthlyAmount: 500 },
    { customerId: '+7', monthlyAmount: 500 },
  ] });
  assert.equal(view.newCustomers, 3);
  assert.ok(view.newList.some((r) => r.customerId === '(7)'));
  assert.equal(view.atRiskCount, 1);
});

test('4 churn BigInt id/amount/view counts read honestly', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 7n, name: 'Fake Seven', joinedDate: '2026-11-01' },
    { id: '7', name: 'Fake Seven Again', joinedDate: '2026-11-01' },
  ], atRisk: [{ customerId: 7n, monthlyAmount: 1500n }] });
  assert.equal(view.start, 1);
  assert.equal(view.revenueAtRisk, 1500);
  const text = churnSummaryText({
    month: '2026-12', start: 5n, newCustomers: '+2', departed: '(1)', stayed: 4, end: 6,
    churnRate: 0.2, atRiskCount: 1n, newList: [], departedList: [], assumptions: [],
  });
  assert.match(text, /5 at month start, 2 new, 1 departed/);
});

test('5 churn extra invisible marks fold in id and name', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C\u034f-1', name: 'Fake\u115f One\ufe0f', joinedDate: '2026-12-02' },
    { id: 'C-1', name: 'Fake Duplicate', joinedDate: '2026-12-02' },
  ] });
  assert.equal(view.newCustomers, 1);
  assert.equal(view.newList[0].customerName, 'Fake One');
});

test('6 churn gone variants out, negation/placeholder deletedAt kept', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C-1', name: 'Fake', joinedDate: '2026-11-01', isDeleted: true },
    { id: 'C-2', name: 'Fake', joinedDate: '2026-11-01', deletedAt: '2026-12-01' },
    { id: 'C-3', name: 'Fake', joinedDate: '2026-11-01', mergedInto: 'C-9' },
    { id: 'C-4', name: 'Fake Four', joinedDate: '2026-11-01', isDeleted: 'not deleted', deletedAt: 'unknown' },
  ] });
  assert.equal(view.start, 1);
});

test('7 churn space-grouped, /- suffix and plus amounts parse', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [], atRisk: [
    { customerId: 'A', monthlyAmount: '1 500' },
    { customerId: 'B', monthlyAmount: '2,000/-' },
    { customerId: 'C', monthlyAmount: '+500' },
  ] });
  assert.equal(view.atRiskUnknownAmount, 0);
  assert.equal(view.revenueAtRisk, 4000);
});

// --- churn-winback (6) ---
test('8 winback compound placeholders blank id/name/mohalla/note/offer', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'Unknown Customer' }),
    qc({ id: 'C-2', name: 'No name', mohalla: 'Unknown Place', disconnectNote: 'No note' }),
  ] });
  assert.equal(queue.length, 1);
  assert.equal(queue[0].customerName, '');
  assert.equal(queue[0].mohalla, '');
  assert.equal(queue[0].disconnectNote, '');
  assert.match(buildWinBackOfferText({ name: 'Untitled' }), /Customer/);
});

test('9 winback dot/tz/fraction datetimes canonicalise, history twins once', () => {
  assert.equal(sanitizeDisconnectDateTime('2026.12.05 10:30'), '2026-12-05T10:30');
  assert.equal(sanitizeDisconnectDateTime('2026-12-05T10:30:00.500+05:00'), '2026-12-05T10:30:00');
  assert.equal(sanitizeDisconnectDateTime('2026-12-05T10:30+99:99'), null);
  const history = sanitizeDisconnectHistory([
    { archivedAt: '2026.12.01 10:00', disconnectReason: 'shifted', winBackEligible: true, disconnectNote: 'Fake\u034f note' },
    { archivedAt: '2026-12-01T10:00+05:00', disconnectReason: 'shifted', winBackEligible: true, disconnectNote: 'Fake note' },
  ]);
  assert.equal(history.length, 1);
  assert.equal(history[0].winBackEligible, true);
});

test('10 winback bracket/plus/BigInt ids dedupe once, display kept', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: '(7)' }), qc({ id: 7 }), qc({ id: 8n }), qc({ id: '+8' }),
  ] });
  assert.deepEqual(queue.map((r) => String(r.customerId)).sort(), ['(7)', '8']);
});

test('11 winback placeholder subscriber phone patterns carry no phone', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', phone: '0300-1231231' }),
    qc({ id: 'C-2', phone: '0300-9999999' }),
    qc({ id: 'C-3', phone: '0300-1111111' }),
    qc({ id: 'C-4', phone: '0300-1212121' }),
    qc({ id: 'C-5', phone: '03000000001' }),
  ] });
  const byId = Object.fromEntries(queue.map((r) => [r.customerId, r.hasPhone]));
  assert.deepEqual(byId, { 'C-1': false, 'C-2': false, 'C-3': false, 'C-4': false, 'C-5': true });
  // Stored-key/boolean strictness stays: case/'yes' variants are corrupt.
  assert.equal(sanitizeDisconnectReason('Competitor'), '');
});

test('12 winback gone variants and Urdu haan opt-out out, disconnected queues', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', isDeleted: true }),
    qc({ id: 'C-2', deletedAt: '2026-12-01' }),
    qc({ id: 'C-3', mergedInto: 'C-9' }),
    qc({ id: 'C-4', doNotContact: 'ہاں' }),
    qc({ id: 'C-5', archived: 'disconnected' }),
    qc({ id: 'C-6', isDeleted: 'not deleted', deletedAt: 'unknown' }),
  ] });
  assert.deepEqual(queue.map((r) => r.customerId).sort(), ['C-5', 'C-6']);
});

test('13 winback customerNumber bracket/plus/BigInt/trailing-dot reads', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', customerNumber: '(7)' }),
    qc({ id: 'C-2', customerNumber: '+8' }),
    qc({ id: 'C-3', customerNumber: 9n }),
    qc({ id: 'C-4', customerNumber: '10.' }),
  ] });
  const byId = Object.fromEntries(queue.map((r) => [r.customerId, r.customerNumber]));
  assert.deepEqual(byId, { 'C-1': 7, 'C-2': 8, 'C-3': 9, 'C-4': 10 });
});

// --- loyalty-retention (7) ---
test('14 loyalty compound placeholders blank name/mohalla, id never matches', () => {
  const rows = buildAtRiskLoyalCustomers({ customers: [
    loyal({ name: 'Unknown Customer', mohalla: 'No place' }),
  ] }, twoComplaints, REF);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerName, '');
  assert.equal(rows[0].mohalla, '');
  assert.equal(countComplaintsInMonth(loyal({ id: 'unknown customer' }), { complaints: [
    { id: 'k1', customerId: 'unknown customer', reportedAt: '2026-12-05T10:00' },
  ] }, '2026-12').total, 0);
});

test('15 loyalty dot/slash dates and month keys read honestly', () => {
  assert.equal(customerTenure(loyal({ connectionDate: '2024.01.15', addedOn: '' }), REF).months, 35);
  assert.equal(complaintMonthOf({ reportedAt: '2026.12.05 10:00' }), '2026-12');
  assert.equal(countComplaintsInMonth(loyal(), twoComplaints, '2026/12').total, 2);
  assert.equal(countComplaintsInMonth(loyal(), twoComplaints, '2026.12').total, 2);
});

test('16 loyalty bracket/plus/BigInt ids match, summary dedupes once', () => {
  const counts = countComplaintsInMonth(loyal({ id: '(7)' }), { complaints: [
    { id: 'k1', customerId: '+007', reportedAt: '2026-12-05T10:00' },
    { id: 'k2', customerId: 7n, reportedAt: '2026-12-06T10:00' },
  ] }, '2026-12');
  assert.equal(counts.total, 2);
  assert.equal(buildLoyaltySummary([
    { customerId: 7n }, { customerId: '(7)' }, { customerId: 'C-8' },
  ]).count, 2);
});

test('17 loyalty gone variants and Urdu haan archived out, negation kept', () => {
  const mk = (over) => buildAtRiskLoyalCustomers({ customers: [loyal(over)] }, twoComplaints, REF).length;
  assert.equal(mk({ isDeleted: true }), 0);
  assert.equal(mk({ deletedAt: '2026-12-01' }), 0);
  assert.equal(mk({ mergedInto: 'c9' }), 0);
  assert.equal(mk({ archived: 'ہاں' }), 0);
  assert.equal(mk({ isDeleted: 'not deleted', deletedAt: 'unknown' }), 1);
});

test('18 loyalty garbage suffix and impossible tz never prove a month', () => {
  assert.equal(complaintMonthOf({ reportedAt: '2026-12-05garbage' }), null);
  assert.equal(complaintMonthOf({ reportedAt: '2026-12-05T10:00+99:99' }), null);
  assert.equal(complaintMonthOf({ reportedAt: '2026-12-05T10:00+05:00' }), '2026-12');
});

test('19 loyalty customerNumber strict canonical, hex forged null', () => {
  const rows = buildAtRiskLoyalCustomers({ customers: [
    loyal({ id: 'c1', customerNumber: '(7)' }),
    loyal({ id: 'c2', customerNumber: '0x10' }),
    loyal({ id: 'c3', customerNumber: 9n }),
    loyal({ id: 'c4', customerNumber: '۱۲' }),
  ] }, { complaints: [
    ...twoComplaints.complaints,
    { id: 'k3', customerId: 'c2', reportedAt: '2026-12-05T10:00' },
    { id: 'k4', customerId: 'c2', reportedAt: '2026-12-06T10:00' },
    { id: 'k5', customerId: 'c3', reportedAt: '2026-12-05T10:00' },
    { id: 'k6', customerId: 'c3', reportedAt: '2026-12-06T10:00' },
    { id: 'k7', customerId: 'c4', reportedAt: '2026-12-05T10:00' },
    { id: 'k8', customerId: 'c4', reportedAt: '2026-12-06T10:00' },
  ] }, REF);
  const byId = Object.fromEntries(rows.map((r) => [r.customerId, r.customerNumber]));
  assert.equal(byId.c1, 7);
  assert.equal(byId.c2, null);
  assert.equal(byId.c3, 9);
  assert.equal(byId.c4, 12);
});

test('20 loyalty extra invisible marks fold in name and mohalla', () => {
  const rows = buildAtRiskLoyalCustomers({ customers: [
    loyal({ name: 'Fake\u034f One\ufe0f', mohalla: 'Fake\u115f Mohalla' }),
  ] }, twoComplaints, REF);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerName, 'Fake One');
  assert.equal(rows[0].mohalla, 'Fake Mohalla');
});
