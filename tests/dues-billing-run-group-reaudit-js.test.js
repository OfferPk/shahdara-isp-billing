// Dues billing-run-log + group-billing re-audit. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBillingRun, normalizeBillingRunList, addBillingRun, annotateBillingRun,
  verifyBillingRun, billingRunsForMonth, billingRunHtml, billingRunCsv,
  validBillingRunMonth, validBillingRunDate
} from '../billing-run-log.js';
import {
  sanitizeBillingGroups, nextGroupId, updateBillingGroup, deleteBillingGroup,
  buildGroupDue, memberDueCents, formatGroupPKR, buildGroupReceipt,
  groupWaadaTargets, allocateGroupProRata, collectGroupPartial,
  billingGroupForCustomer, billingGroupsSummary
} from '../group-billing.js';

const run = (o = {}) => ({
  id: 'RUN-1', runMonth: '2026-11', runDate: '2026-11-01', operator: 'Pattern Operator',
  generatedBillIds: ['B1', 'B2'], skippedBills: [{ billId: 'B9', reason: 'exited' }], ...o
});
const cust = (id, n, o = {}) => ({
  id, customerNumber: n, name: `Pattern ${n}`, archived: false,
  bills: [{ month: '2026-11', dueAmount: 1000, payments: [] }], ...o
});

test('1 stored dot/slash/datetime month+date canonical, strict pinned', () => {
  assert.equal(validBillingRunMonth('2026/11'), false);
  assert.equal(validBillingRunDate('2026.11.01'), false);
  assert.equal(normalizeBillingRun(run({ runMonth: '2026.11', runDate: '2026/11/01' })).runMonth, '2026-11');
  assert.equal(normalizeBillingRun(run({ runDate: '2026-11-01T09:00:00' })).runDate, '2026-11-01');
});
test('2 placeholder id/operator/exception fallback, alone null', () => {
  const clean = normalizeBillingRun(run({ id: 'N/A.', runId: 'RUN-9', operator: 'unknown', runBy: 'Pattern Operator', exceptionReportRef: '—', exceptionRef: 'EXC-1' }));
  assert.equal(clean.id, 'RUN-9');
  assert.equal(clean.operator, 'Pattern Operator');
  assert.equal(clean.exceptionReportRef, 'EXC-1');
  assert.equal(normalizeBillingRun(run({ operator: 'unknown' })), null);
});
test('3 gone entry status/state/flags excluded, getter entry dropped', () => {
  const bad = Object.defineProperty({}, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeBillingRunList([
    run({ status: 'Voided.' }), run({ id: 'RUN-2', state: 'deleted' }),
    run({ id: 'RUN-3', archived: 'haan' }), run({ id: 'RUN-4' }), bad
  ]).length, 1);
});
test('4 generated separator string, placeholder drop, canonical dup, skipped overlap refused', () => {
  assert.deepEqual(normalizeBillingRun(run({ generatedBillIds: 'B1; b1. | N/A, B2' })).generatedBillIds, ['B1', 'B2']);
  assert.equal(normalizeBillingRun(run({ generatedBillIds: ['b9.'] })), null);
});
test('5 skipped placeholder bill/reason/name fallback', () => {
  const s = normalizeBillingRun(run({ skippedBills: [{ billId: '—', id: 'B9', reason: 'unknown', skipReason: 'exited', customerName: 'N/A', name: 'Pattern Ahmed' }] })).skippedBills[0];
  assert.deepEqual([s.billId, s.reason, s.customerName], ['B9', 'exited', 'Pattern Ahmed']);
});
test('6 correction dot date, annotate canonical runId, dup note punct idempotent', () => {
  let list = addBillingRun([], run());
  list = annotateBillingRun(list, { runId: 'run-1.', note: 'fix', date: '2026.11.03' });
  list = annotateBillingRun(list, { runId: 'RUN-1', note: 'Fix.', date: '2026-11-03' });
  assert.equal(list[0].notes.length, 1);
  assert.equal(list[0].notes[0].date, '2026-11-03');
});
test('7 runsForMonth dot month, verify dot-month gone bills excluded canonical ids', () => {
  assert.equal(billingRunsForMonth([run()], '2026.11').length, 1);
  assert.equal(verifyBillingRun(run(), [
    { id: 'b1.', month: '2026.11' }, { id: 'B2', billMonth: '2026/11' },
    { id: 'B3', month: '2026-11', state: 'voided' }
  ]).matches, true);
});
test('8 csv pipe/percent defuse', () => {
  assert.ok(billingRunCsv([run({ operator: '%SUM(A1)' })]).includes("'%SUM"));
  assert.ok(billingRunCsv([run({ exceptionReportRef: '|cmd' })]).includes("'|cmd"));
});
test('9 html verification canonical runId numeric-string counts', () => {
  assert.ok(billingRunHtml(run(), {
    runId: 'run-1.', matches: true, generatedCount: '2', expectedCount: '۲',
    missingBillIds: [], extraBillIds: []
  }).includes('Count matches'));
});
test('10 title placeholder fallback, member string placeholder canonical dup, getter dropped', () => {
  const bad = Object.defineProperty({}, 'groupTitle', { get() { throw new Error('x'); } });
  const groups = sanitizeBillingGroups([
    { groupTitle: 'N/A.', title: 'Pattern Family', memberIds: 'a; A. , unknown, b' }, bad
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].groupTitle, 'Pattern Family');
  assert.deepEqual(groups[0].memberIds, ['a', 'b']);
});
test('11 group id variants canonical, next/update/delete canonical', () => {
  assert.equal(sanitizeBillingGroups([{ billingGroupId: 'grp-101.', groupTitle: 'A', memberIds: ['a'] }])[0].billingGroupId, 'GRP-101');
  assert.equal(nextGroupId([{ billingGroupId: 'grp 105' }]), 'GRP-106');
  assert.equal(updateBillingGroup([{ billingGroupId: 'GRP-101', groupTitle: 'A', memberIds: ['a'] }], 'grp-101.', { groupTitle: 'B', memberIds: ['a'] })[0].groupTitle, 'B');
  assert.equal(deleteBillingGroup([{ billingGroupId: 'GRP-101', groupTitle: 'A', memberIds: ['a'] }], 'GRP 101').length, 0);
});
test('12 createdAt dot/datetime canonical impossible dropped', () => {
  assert.equal(sanitizeBillingGroups([{ groupTitle: 'A', memberIds: ['a'], createdAt: '2026.11.01' }])[0].createdAt, '2026-11-01');
  assert.equal(sanitizeBillingGroups([{ groupTitle: 'A', memberIds: ['a'], createdAt: '2026-02-31' }])[0].createdAt, '');
  assert.ok(sanitizeBillingGroups([{ groupTitle: 'A', memberIds: ['a'], createdAt: '2026-11-01T09:00:00.000Z' }])[0].createdAt.startsWith('2026-11-01'));
});
test('13 archived/gone both fields haan/state/flags, false pinned payable', () => {
  const due = buildGroupDue({ groupTitle: 'F', memberIds: ['a', 'b', 'c', 'd'] }, [
    cust('a', 1, { archived: 'haan' }), cust('b', 2, { state: 'Deleted.' }),
    cust('c', 3, { trashed: true }), cust('d', 4, { archived: 'false' })
  ], '2026-11');
  assert.equal(due.totalCents, 100000);
  assert.equal(due.members.filter((m) => m.archived).length, 3);
});
test('14 memberDue dot-month gone bill next, currency due/payment, voided-state payment', () => {
  assert.equal(memberDueCents(cust('a', 1, { bills: [
    { month: '2026.11', dueAmount: 5000, state: 'voided', payments: [] },
    { month: '2026/11', dueAmount: 'PKR 1,500', payments: [{ amount: 'Rs. 500/-' }, { amount: 400, state: 'Voided.' }] }
  ] }), '2026-11').dueCents, 100000);
});
test('15 allocation cents Urdu/comma string, throwing allocation fallback bill', () => {
  assert.equal(memberDueCents(cust('a', 1), '2026-11', { forMonth: () => ({ balanceDueCents: '۱۵۰,۰۰۰' }) }).dueCents, 150000);
  assert.equal(memberDueCents(cust('a', 1), '2026-11', { forMonth() { throw new Error('x'); } }).dueCents, 100000);
});
test('16 collect partial currency/Urdu cash, bool pinned refuse', () => {
  const state = { customers: [cust('a', 1), cust('b', 2)] };
  const group = { groupTitle: 'F', memberIds: ['a', 'b'] };
  const result = collectGroupPartial(state, group, {
    amountReceived: 'PKR ۱,۵۰۰', month: '2026-11', execute: (s) => ({ nextState: s })
  });
  assert.equal(result.totalCents, 150000);
  assert.throws(() => collectGroupPartial(state, group, {
    amountReceived: true, month: '2026-11', execute: (s) => ({ nextState: s })
  }), /cash received/);
});
test('17 pro-rata cents strings canonical dup placeholder name fallback', () => {
  const split = allocateGroupProRata([
    { customerId: 'a', name: 'N/A', customerName: 'Pattern A', dueCents: '۱۰۰۰۰۰' },
    { customerId: 'A.', dueCents: 100000 },
    { customerId: 'b', dueCents: '100,000' }
  ], '۱۰۰۰۰۰');
  assert.equal(split.length, 2);
  assert.equal(split[0].name, 'Pattern A');
  assert.equal(split[0].amountCents, 50000);
});
test('18 waada outcome punct/synonym remaining Urdu canonical dup', () => {
  assert.equal(groupWaadaTargets([
    { outcome: 'Partial.', remainingCents: '۵۰,۰۰۰', customerId: 'a', name: 'Pattern' },
    { outcome: 'still_due', remainingCents: 100, customerId: 'A.' }
  ]).length, 1);
  assert.equal(groupWaadaTargets([{ outcome: 'unpaid.', remainingCents: '5000', customerId: 'b' }])[0].remainingCents, 5000);
});
test('19 receipt outcome punct name/title fallback cents strings dot month/date', () => {
  const receipt = buildGroupReceipt({
    groupTitle: 'unknown', title: 'Pattern Family', month: '2026.11', date: '2026/11/01', method: 'Cash',
    outcomes: [{ name: 'N/A', customerName: 'Pattern Ahmed', customerNumber: 1, outcome: 'Paid.', amountCents: '۱۰۰۰۰۰' }],
    totalCents: '100,000'
  });
  assert.ok(receipt.text.includes('Pattern Family'));
  assert.ok(receipt.text.includes('Pattern Ahmed'));
  assert.ok(receipt.text.includes('2026-11'));
  assert.ok(receipt.text.includes('Rs. 1,000'));
});
test('20 format Urdu cents, groupForCustomer canonical, summary canonical no double', () => {
  assert.equal(formatGroupPKR('۱۵۰۰۵۰'), 'Rs. 1,500.50');
  assert.equal(billingGroupForCustomer([{ groupTitle: 'A', memberIds: ['CUST-76'] }], 'cust-76.').groupTitle, 'A');
  assert.equal(billingGroupsSummary([
    { groupTitle: 'A', memberIds: ['a'] }, { groupTitle: 'B', memberIds: ['A.'] }
  ], [cust('a', 1)], '2026-11').totalDueCents, 100000);
});
