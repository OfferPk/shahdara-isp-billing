// Customers churn/loyalty re-audit JS batch: 20 verified guards.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMonthlyChurnSummary, churnSummaryText, churnCsv } from '../churn-summary.js';
import {
  sanitizeDisconnectDetails, sanitizeDisconnectHistory,
  buildWinBackQueue, buildDisconnectAnalytics, buildWinBackOfferText,
} from '../churn-winback.js';
import {
  customerTenure, countComplaintsInMonth, complaintMonthOf,
  buildAtRiskLoyalCustomers, buildLoyaltySummary,
} from '../loyalty-retention.js';

const thrower = (obj, prop) => Object.defineProperty({ ...obj }, prop, { get() { throw new Error('boom'); } });
const qc = (over = {}) => ({
  id: 'C-1', customerNumber: 1, name: 'Fake One', phone: '03000000001',
  mohalla: 'Fake Mohalla', archived: true, archivedAt: '2026-12-05T10:00',
  disconnectReason: 'shifted', winBackEligible: true, ...over,
});
const REF = new Date('2026-12-18T10:00:00Z');
const loyal = (over = {}) => ({
  id: 'c1', customerNumber: 7, name: 'Fake One', mohalla: 'Fake Mohalla',
  connectionDate: '2024-01-15', addedOn: '2024-01-15',
  serviceStatus: 'active', archived: false, incidents: [], serviceStatusHistory: [], ...over,
});
const twoComplaints = { complaints: [
  { id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' },
  { id: 'k2', customerId: 'c1', reportedAt: '2026-12-06T10:00' },
] };

// --- churn-summary (6) ---
test('1 churn placeholder ids never count as customers or at-risk rows', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'unknown', name: 'Fake', joinedDate: '2026-11-01' },
    { id: '(n/a).', name: 'Fake', joinedDate: '2026-11-01' },
    { id: '---', name: 'Fake', joinedDate: '2026-11-01' },
    { id: '#0', name: 'Fake', joinedDate: '2026-11-01' },
    { id: 'C-5', name: 'Fake Five', joinedDate: '2026-11-01' },
  ], atRisk: [
    { customerId: 'unknown', monthlyAmount: 1000 },
    { customerId: '#00', monthlyAmount: 1000 },
    { customerId: 'C-5', monthlyAmount: 1000 },
  ] });
  assert.equal(view.start, 1);
  assert.equal(view.atRiskCount, 1);
  assert.equal(view.revenueAtRisk, 1000);
});

test('2 churn hash-zero id variant is the same customer once', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: '#007', name: 'Fake Seven', joinedDate: '2026-11-01' },
    { id: 7, name: 'Fake Seven Again', joinedDate: '2026-11-01' },
    { id: 'C-8', name: 'Fake Eight', joinedDate: '2026-11-01' },
  ], atRisk: [
    { customerId: '#007', monthlyAmount: 500 },
    { customerId: '7', monthlyAmount: 500 },
  ] });
  assert.equal(view.start, 2);
  assert.equal(view.atRiskCount, 1);
  assert.equal(view.revenueAtRisk, 500);
});

test('3 churn punct-wrapped placeholder name falls back to id, tatweel cleans', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C-9', name: '(unknown).', joinedDate: '2026-12-02' },
    { id: 'C-10', name: 'Fakeـ One', joinedDate: '2026-12-03' },
  ] });
  assert.deepEqual(view.newList.map((r) => r.customerName), ['C-9', 'Fake One']);
});

test('4 churn lakh-grouped and fullwidth-comma amounts parse honestly', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [], atRisk: [
    { customerId: 'A', monthlyAmount: '1,00,000' },
    { customerId: 'B', monthlyAmount: '１，５００' },
    { customerId: 'C', monthlyAmount: '12,34,567.50' },
  ] });
  assert.equal(view.atRiskUnknownAmount, 0);
  assert.equal(view.revenueAtRisk, 1336067.5);
});

test('5 churn getter-throw rows drop, the summary survives', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    thrower({ id: 'C-1', joinedDate: '2026-11-01' }, 'name'),
    { id: 'C-2', name: 'Fake Two', joinedDate: '2026-11-01' },
  ], atRisk: [
    thrower({ customerId: 'C-2' }, 'monthlyAmount'),
    { customerId: 'C-3', monthlyAmount: 700 },
  ] });
  assert.equal(view.start, 1);
  assert.equal(view.revenueAtRisk, 700);
  assert.doesNotThrow(() => churnSummaryText(thrower({ month: '2026-12' }, 'start')));
});

test('6 churn forged view counts/percent/revenue cannot forge figures', () => {
  const text = churnSummaryText({
    month: '2026-12', start: '0x10', newCustomers: true, departed: [5],
    stayed: 9, end: 10, netChange: '0x5', churnRate: 0.1, churnRatePercent: 99999,
    revenueAtRisk: 1e21, atRiskCount: '0x2', newList: [], departedList: [], assumptions: [],
  });
  assert.match(text, /0 at month start, 0 new, 0 departed/);
  assert.match(text, /churn rate 10%/);
  assert.match(text, /Rs\. 0 across 0 at-risk/);
  assert.doesNotMatch(churnCsv({ month: '2026-12', churnRate: -2, churnRatePercent: -200, revenueAtRisk: 10.005 }), /-200|10\.005/);
});

// --- churn-winback (7) ---
test('7 winback archived spellings queue and count, negation stays out', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', archived: 'true' }), qc({ id: 'C-2', archived: 'yes' }),
    qc({ id: 'C-3', archived: 1 }), qc({ id: 'C-4', archived: 'on' }),
    qc({ id: 'C-5', archived: 'false' }), qc({ id: 'C-6', archived: 'not archived' }),
  ] });
  assert.deepEqual(queue.map((r) => r.customerId).sort(), ['C-1', 'C-2', 'C-3', 'C-4']);
  const analytics = buildDisconnectAnalytics({ customers: [qc({ archived: 'true' })] }, new Date('2026-12-15T10:00:00'));
  assert.equal(analytics.totalArchived, 1);
});

test('8 winback placeholder phone patterns carry no usable phone', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', phone: '0300-0000000' }),
    qc({ id: 'C-2', phone: '1234567' }),
    qc({ id: 'C-3', phone: '7654321' }),
    qc({ id: 'C-4', phone: '03000000001' }),
  ] });
  const byId = Object.fromEntries(queue.map((r) => [r.customerId, r.hasPhone]));
  assert.deepEqual(byId, { 'C-1': false, 'C-2': false, 'C-3': false, 'C-4': true });
});

test('9 winback opt-out spellings and gone status never queue', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', doNotContact: 'true' }),
    qc({ id: 'C-2', deleted: 'yes' }),
    qc({ id: 'C-3', status: 'deleted' }),
    qc({ id: 'C-4', optOut: 'on' }),
    qc({ id: 'C-5', status: 'not deleted', doNotContact: 'false' }),
  ] });
  assert.deepEqual(queue.map((r) => r.customerId), ['C-5']);
});

test('10 winback placeholder id refused, hash-zero duplicate once', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'unknown' }), qc({ id: '(n/a)' }), qc({ id: '#007' }), qc({ id: 7 }),
  ] });
  assert.deepEqual(queue.map((r) => String(r.customerId)), ['#007']);
  const analytics = buildDisconnectAnalytics({ customers: [
    qc({ id: 'unknown' }), qc({ id: '#007' }), qc({ id: 7 }),
  ] }, new Date('2026-12-15T10:00:00'));
  assert.equal(analytics.totalArchived, 1);
});

test('11 winback getter-throw rows drop, queue and analytics survive', () => {
  const queue = buildWinBackQueue({ customers: [
    thrower(qc(), 'name'), qc({ id: 'C-2' }),
  ] });
  assert.deepEqual(queue.map((r) => r.customerId), ['C-2']);
  assert.doesNotThrow(() => buildDisconnectAnalytics({ customers: [thrower(qc(), 'disconnectReason'), qc({ id: 'C-2' })] }, new Date('2026-12-15T10:00:00')));
  assert.doesNotThrow(() => sanitizeDisconnectDetails(thrower({ disconnectReason: 'shifted' }, 'disconnectNote')));
});

test('12 winback customerNumber strict: hex/bool/fraction/negative null', () => {
  const queue = buildWinBackQueue({ customers: [
    qc({ id: 'C-1', customerNumber: '0x10' }),
    qc({ id: 'C-2', customerNumber: true }),
    qc({ id: 'C-3', customerNumber: 7.5 }),
    qc({ id: 'C-4', customerNumber: -3 }),
    qc({ id: 'C-5', customerNumber: '۱۲' }),
  ] });
  const byId = Object.fromEntries(queue.map((r) => [r.customerId, r.customerNumber]));
  assert.deepEqual(byId, { 'C-1': null, 'C-2': null, 'C-3': null, 'C-4': null, 'C-5': 12 });
});

test('13 winback history tatweel twin dedupes, placeholder note blanks', () => {
  const history = sanitizeDisconnectHistory([
    { archivedAt: '2026-12-01T10:00', disconnectReason: 'shifted', winBackEligible: true, disconnectNote: 'Fakeـ note' },
    { archivedAt: '2026/12/01 10:00', disconnectReason: 'shifted', winBackEligible: true, disconnectNote: 'Fake note' },
  ]);
  assert.equal(history.length, 1);
  assert.equal(sanitizeDisconnectDetails({ disconnectNote: '(n/a).' }).disconnectNote, '');
  assert.match(buildWinBackOfferText({ name: '--' }), /Customer/);
});

// --- loyalty-retention (7) ---
test('14 loyalty fullwidth digits prove tenure, complaint month and month arg', () => {
  assert.equal(customerTenure(loyal({ connectionDate: '２０２４-０１-１５', addedOn: '' }), REF).months, 35);
  assert.equal(complaintMonthOf({ reportedAt: '２０２６-１２-０５T１０:００' }), '2026-12');
  assert.equal(countComplaintsInMonth(loyal(), twoComplaints, '２０２６-１２').total, 2);
});

test('15 loyalty canonical id variants match, duplicate complaint variant once', () => {
  const counts = countComplaintsInMonth(loyal({ id: 'C-01' }), { complaints: [
    { id: '#k01', customerId: '#c1', reportedAt: '2026-12-05T10:00' },
    { id: 'k-1', customerId: 'c_1', reportedAt: '2026-12-05T10:00' },
    { id: 'k2', customerId: 'C1', reportedAt: '2026-12-06T10:00' },
  ] }, '2026-12');
  assert.equal(counts.total, 2);
});

test('16 loyalty placeholder id never matches, summary hash/placeholder once', () => {
  assert.equal(countComplaintsInMonth(loyal({ id: 'unknown' }), { complaints: [
    { id: 'k1', customerId: 'unknown', reportedAt: '2026-12-05T10:00' },
  ] }, '2026-12').total, 0);
  assert.equal(buildLoyaltySummary([
    { customerId: '#007' }, { customerId: 7 }, { customerId: 'unknown' }, { customerId: '(n/a)' }, { customerId: 'C-8' },
  ]).count, 2);
});

test('17 loyalty getter-throw rows drop, panel and summary survive', () => {
  const rows = buildAtRiskLoyalCustomers({ customers: [
    thrower(loyal(), 'name'),
    loyal({ id: 'c2' }),
  ] }, { complaints: [
    { id: 'k1', customerId: 'c2', reportedAt: '2026-12-05T10:00' },
    { id: 'k2', customerId: 'c2', reportedAt: '2026-12-06T10:00' },
  ] }, REF);
  assert.deepEqual(rows.map((r) => r.customerId), ['c2']);
  assert.doesNotThrow(() => buildLoyaltySummary([thrower({ customerId: 'c1' }, 'customerId'), { customerId: 'c2' }]));
  assert.doesNotThrow(() => countComplaintsInMonth(loyal(), { complaints: [thrower({ id: 'k1', customerId: 'c1' }, 'reportedAt')] }, '2026-12'));
});

test('18 loyalty impossible clock suffix never proves tenure', () => {
  assert.equal(customerTenure(loyal({ connectionDate: '2024-01-15T99:99', addedOn: '' }), REF).months, null);
  assert.equal(customerTenure(loyal({ connectionDate: '2024-01-15T10:30+99:99', addedOn: '' }), REF).months, null);
  assert.equal(customerTenure(loyal({ connectionDate: '2024-01-15T10:30', addedOn: '' }), REF).months, 35);
});

test('19 loyalty tatweel/bidi-isolate cleans, placeholder name/mohalla blank', () => {
  const [row] = buildAtRiskLoyalCustomers({ customers: [
    loyal({ name: 'Fakeـ \u2066One', mohalla: '(unknown).' }),
  ] }, twoComplaints, REF);
  assert.equal(row.customerName, 'Fake One');
  assert.equal(row.mohalla, '');
  const [row2] = buildAtRiskLoyalCustomers({ customers: [
    loyal({ name: '(unknown).' }),
  ] }, twoComplaints, REF);
  assert.equal(row2.customerName, '');
});

test('20 loyalty archived-on stays out, punct status variant still flags', () => {
  assert.equal(buildAtRiskLoyalCustomers({ customers: [loyal({ archived: 'on' })] }, twoComplaints, REF).length, 0);
  assert.equal(buildAtRiskLoyalCustomers({ customers: [loyal({ archived: 'disconnected' })] }, twoComplaints, REF).length, 0);
  assert.equal(buildAtRiskLoyalCustomers({ customers: [loyal({ serviceStatus: 'Active.' })] }, twoComplaints, REF).length, 1);
  assert.equal(buildAtRiskLoyalCustomers({ customers: [loyal({ serviceStatus: 'not active' })] }, twoComplaints, REF).length, 0);
});
