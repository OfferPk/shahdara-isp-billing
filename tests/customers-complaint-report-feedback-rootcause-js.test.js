// Customers complaint-report / feedback-trend / root-cause JS batch.
// Pattern-fake data only. Probe on the pre-batch modules: 0/20.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyComplaintReport, buildReportCsv, buildReportWhatsAppSummary, buildPrintableReportHtml
} from '../monthly-complaint-report.js';
import {
  normalizeFeedbackTrendRow, feedbackTrendFor, feedbackTrendMohallas,
  feedbackTrendText, feedbackTrendHtml, feedbackTrendCsv
} from '../feedback-trend.js';
import {
  cleanRootCauseCategory, normalizeRootCauseCode, normalizeRootCauseLink,
  findRootCauseCode, removeRootCauseCode, rootCauseCounts, rootCauseCsv
} from '../root-cause.js';

const C = (o = {}) => ({
  id: 'CMP-1', customerId: 'c1', customerName: 'Test Customer 11', zone: 'Zone A',
  issueCategory: 'Fiber Cut', reportedAt: '2026-10-05T10:00', resolvedAt: '2026-10-05T14:00',
  downtimeHours: 4, status: 'Resolved', resolutionNote: 'Fixed', ...o
});

test('month argument folds Urdu digits; month 13 and year 0000 are zeroed', () => {
  assert.equal(buildMonthlyComplaintReport([C()], '۲۰۲۶-۱۰').summary.totalComplaints, 1);
  assert.equal(buildMonthlyComplaintReport([C({ reportedAt: '2026-13-05T10:00' })], '2026-13').summary.totalComplaints, 0);
  assert.equal(buildMonthlyComplaintReport([C({ reportedAt: '0000-10-05T10:00' })], '0000-10').summary.totalComplaints, 0);
});
test('reportedAt in Urdu digits lands in its month', () => {
  assert.equal(buildMonthlyComplaintReport([C({ reportedAt: '۲۰۲۶-۱۰-۰۵T۱۰:۰۰' })], '2026-10').summary.totalComplaints, 1);
});
test('status spellings canonicalise in summary, log and per-customer', () => {
  const r = buildMonthlyComplaintReport([C({ status: ' resolved ' }), C({ id: 'CMP-2', status: 'IN-PROGRESS', resolvedAt: '' })], '2026-10');
  assert.equal(r.summary.resolvedCount, 1);
  assert.equal(r.log[1].status, 'In Progress');
  assert.equal(r.perCustomer[0].pendingCount, 1);
});
test('customer identity variants merge into one row', () => {
  const r = buildMonthlyComplaintReport([
    C({ customerId: ' C1 ' }), C({ id: 'CMP-2', customerId: 'c1' }),
    C({ id: 'CMP-3', customerId: null, customerName: 'Test  Customer 22' }),
    C({ id: 'CMP-4', customerId: '', customerName: 'test customer 22' })
  ], '2026-10');
  assert.equal(r.perCustomer.length, 2);
});
test('placeholder id/zone never merges strangers or shows as real', () => {
  const r = buildMonthlyComplaintReport([
    C({ customerId: 'N/A', customerName: 'Test Customer 11', zone: 'N/A' }),
    C({ id: 'CMP-2', customerId: 'n/a', customerName: 'Test Customer 22', zone: '-' })
  ], '2026-10');
  assert.equal(r.perCustomer.length, 2);
  assert.ok(r.perCustomer.every((p) => p.areaZone === ''));
});
test('downtime: Urdu-digit string counts, boolean/blank junk is zero', () => {
  const r = buildMonthlyComplaintReport([
    C({ downtimeHours: '۲.۵' }), C({ id: 'CMP-2', downtimeHours: true }), C({ id: 'CMP-3', downtimeHours: '  ' })
  ], '2026-10');
  assert.equal(r.perCustomer[0].totalDowntime, 2.5);
});
test('duplicate complaint id counts once', () => {
  assert.equal(buildMonthlyComplaintReport([C(), C()], '2026-10').summary.totalComplaints, 1);
});
test('deleted/archived complaints (incl. string flags) stay out', () => {
  const r = buildMonthlyComplaintReport([C({ deleted: true }), C({ id: 'CMP-2', archived: 'yes' }), C({ id: 'CMP-3' })], '2026-10');
  assert.equal(r.summary.totalComplaints, 1);
});
test('report CSV guards spreadsheet formulas', () => {
  const csv = buildReportCsv(buildMonthlyComplaintReport([C({ customerName: '=2+5', resolutionNote: '@SUM(A1)' })], '2026-10'));
  assert.ok(csv.includes("'=2+5"));
  assert.ok(!csv.includes(',@SUM'));
});
test('damaged report exports never crash; print escapes forged numbers', () => {
  const bad = { month: '2026-10', summary: null, perCustomer: [{ customerName: 'X', complaintCount: '<script>1</script>', totalDowntime: 'x', status: 'Pending' }], byCause: 'junk', log: [null] };
  assert.equal(typeof buildReportCsv(bad), 'string');
  assert.equal(typeof buildReportWhatsAppSummary(bad), 'string');
  assert.ok(!buildPrintableReportHtml(bad).includes('<script>1</script>'));
});
test('feedback date folds Urdu digits; year 0000 rejected', () => {
  assert.equal(normalizeFeedbackTrendRow({ mohalla: 'M', date: '۲۰۲۶-۱۱-۰۲', rating: 'satisfied' }).date, '2026-11-02');
  assert.equal(normalizeFeedbackTrendRow({ mohalla: 'M', date: '0000-11-02', rating: 'satisfied' }), null);
});
test('placeholder mohalla rejected; whitespace/bidi variants merge', () => {
  assert.equal(normalizeFeedbackTrendRow({ mohalla: 'N/A', date: '2026-11-02', rating: 'satisfied' }), null);
  assert.equal(feedbackTrendMohallas([
    { mohalla: 'Mohalla  North', date: '2026-11-02', rating: 'satisfied' },
    { mohalla: 'mohalla‏ north', date: '2026-11-03', rating: 'satisfied' }
  ]).length, 1);
});
test('rating punctuation variants fold; placeholder comments are not themes', () => {
  const t = feedbackTrendFor([
    { mohalla: 'M', date: '2026-11-02', rating: 'Satisfied.', comment: 'N/A' },
    { mohalla: 'M', date: '2026-11-03', rating: 'partly satisfied!', comment: '-' }
  ], 'M', '2026-11-01', '2026-11-30');
  assert.equal(t.total, 2);
  assert.equal(t.themes.length, 0);
});
test('damaged trend text/html/csv never crash', () => {
  assert.equal(typeof feedbackTrendText({ hasFeedback: true, mohalla: 'M', from: 'a', to: 'b', total: 'x' }), 'string');
  assert.equal(typeof feedbackTrendHtml({ hasFeedback: true, mohalla: 'M' }), 'string');
  assert.equal(typeof feedbackTrendCsv([null, { mohalla: 'M' }]), 'string');
});
test('feedback CSV guards formulas and quotes carriage returns', () => {
  const csv = feedbackTrendCsv([{ mohalla: '=M', from: '2026-11-01', to: '2026-11-30', total: 1, satisfied: 1, partlySatisfied: 0, notSatisfied: 0, themes: [{ theme: 'a\rb', count: 1 }] }]);
  assert.ok(csv.includes("'=M"));
  assert.ok(csv.includes('"a\rb"'));
});
test('root-cause category separator variants fold', () => {
  assert.equal(cleanRootCauseCategory('customer_side'), 'customer-side');
  assert.equal(cleanRootCauseCategory('Customer Side'), 'customer-side');
});
test('placeholder code/meaning rejected; numeric link ids canonicalise', () => {
  assert.equal(normalizeRootCauseCode({ code: 'N/A', meaning: 'x' }), null);
  assert.equal(normalizeRootCauseCode({ code: 'CUT', meaning: '-' }), null);
  assert.equal(normalizeRootCauseLink({ id: 7, ticketId: 101, code: 'cut' }).ticketId, '101');
});
test('one link per ticket in a stored list; counts never inflate', () => {
  const codes = [{ code: 'CUT', meaning: 'Fiber cut', category: 'cable' }];
  const links = [
    { id: 'L-1', ticketId: 'T-1', code: 'CUT' },
    { id: ' l-1 ', ticketId: 'T-1', code: 'CUT' },
    { id: 'L-2', ticketId: ' t-1 ', code: 'CUT' }
  ];
  assert.equal(rootCauseCounts(links, codes)[0].count, 1);
});
test('code separator variants find and remove the same code', () => {
  const codes = [{ code: 'FC 1', meaning: 'Fiber cut', category: 'cable' }];
  assert.ok(findRootCauseCode(codes, 'fc-1'));
  assert.equal(removeRootCauseCode(codes, [], 'FC_1').codes.length, 0);
});
test('root-cause CSV guards spreadsheet formulas', () => {
  const csv = rootCauseCsv([], [{ code: 'CUT', meaning: '=cmd', category: 'cable' }]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes(',=cmd'));
});
