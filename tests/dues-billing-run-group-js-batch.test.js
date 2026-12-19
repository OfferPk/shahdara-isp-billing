// Dues billing-run-log + group-billing JS batch. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBillingRun, addBillingRun, annotateBillingRun, verifyBillingRun,
  billingRunHtml, billingRunCsv, validBillingRunMonth, validBillingRunDate
} from '../billing-run-log.js';
import {
  sanitizeBillingGroups, buildGroupFields, buildGroupDue, memberDueCents,
  formatGroupPKR, buildGroupReceipt, groupWaadaTargets, allocateGroupProRata,
  collectGroupFull, collectGroupPartial, billingGroupsSummary
} from '../group-billing.js';

const run = (o = {}) => ({
  id: 'RUN-1', runMonth: '2026-11', runDate: '2026-11-01', operator: 'Fake Operator',
  generatedBillIds: ['B1', 'B2'], skippedBills: [{ billId: 'B9', reason: 'exited' }], ...o
});
const cust = (id, n, o = {}) => ({
  id, customerNumber: n, name: `Fake ${n}`, archived: false,
  bills: [{ month: '2026-11', dueAmount: 1000, payments: [] }], ...o
});

test('1 Urdu-digit run month/date fold to canonical', () => {
  const clean = normalizeBillingRun(run({ runMonth: '۲۰۲۶-۱۱', runDate: '۲۰۲۶-۱۱-۰۱' }));
  assert.equal(clean.runMonth, '2026-11');
  assert.equal(clean.runDate, '2026-11-01');
  assert.equal(validBillingRunMonth('٢٠٢٦-١١'), true);
  assert.equal(validBillingRunDate('۲۰۲۶-۰۲-۳۰'), false);
});

test('2 bool/object/placeholder operator and id refused', () => {
  assert.equal(normalizeBillingRun(run({ operator: true })), null);
  assert.equal(normalizeBillingRun(run({ operator: {} })), null);
  assert.equal(normalizeBillingRun(run({ operator: 'N/A' })), null);
  assert.equal(normalizeBillingRun(run({ id: 'not set' })), null);
});

test('3 bidi/control/newline cannot forge run-log lines', () => {
  const clean = normalizeBillingRun(run({
    operator: 'Fake\u202eOperator\nTOTAL',
    skippedBills: [{ billId: 'B9', reason: 'x\rFORGED' }]
  }));
  assert.ok(!/[\n\r\u202e]/.test(clean.operator));
  assert.ok(!/[\n\r]/.test(clean.skippedBills[0].reason));
});

test('4 CSV formula guard and CR quoting', () => {
  const csv = billingRunCsv([run({ operator: '=2+2' })]);
  assert.match(csv, /'=2\+2/);
  assert.ok(!csv.split('\n')[1].startsWith('RUN-1,2026-11,2026-11-01,='));
});

test('5 duplicate skipped bill and generated∩skipped refused; non-array skipped refused', () => {
  assert.equal(normalizeBillingRun(run({
    skippedBills: [{ billId: 'B9', reason: 'a' }, { billId: 'B9', reason: 'b' }]
  })), null);
  assert.equal(normalizeBillingRun(run({ generatedBillIds: ['B1', 'B9'] })), null);
  assert.equal(normalizeBillingRun(run({ skippedBills: 'B9' })), null);
});

test('6 verify dedupes duplicate expected bills', () => {
  const v = verifyBillingRun(run(), [
    { id: 'B1', month: '2026-11' }, { id: 'B1', month: '2026-11' }, { id: 'B2', month: '2026-11' }
  ]);
  assert.equal(v.expectedCount, 2);
  assert.equal(v.matches, true);
});

test('7 forged verification object cannot crash html', () => {
  const html = billingRunHtml(run(), { runId: 'RUN-1', matches: false });
  assert.match(html, /2026-11/);
  assert.doesNotMatch(html, /does not match/);
});

test('8 duplicate correction note is idempotent', () => {
  let list = addBillingRun([], run());
  list = annotateBillingRun(list, { runId: 'RUN-1', note: 'fix', date: '2026-11-03' });
  list = annotateBillingRun(list, { runId: 'RUN-1', note: 'fix', date: '2026-11-03' });
  assert.equal(list[0].notes.length, 1);
});

test('9 duplicate memberIds never double the group total or collect twice', () => {
  const due = buildGroupDue({ groupTitle: 'F', memberIds: ['a', 'a'] }, [cust('a', 1)], '2026-11');
  assert.equal(due.totalCents, 100000);
  assert.equal(due.members.length, 1);
});

test('10 archived spelling variants excluded; "false" stays payable', () => {
  const due = buildGroupDue({ groupTitle: 'F', memberIds: ['a', 'b'] },
    [cust('a', 1, { archived: 'true' }), cust('b', 2, { archived: 'false' })], '2026-11');
  assert.deepEqual(due.members.map((m) => m.status), ['archived', 'due']);
  assert.equal(due.totalCents, 100000);
});

test('11 duplicate/canonical group ids reassigned uniquely', () => {
  const clean = sanitizeBillingGroups([
    { billingGroupId: 'GRP-101', groupTitle: 'A', memberIds: ['a'] },
    { billingGroupId: 'GRP-0101', groupTitle: 'B', memberIds: ['b'] },
    { billingGroupId: 'GRP-101', groupTitle: 'C', memberIds: ['c'] }
  ]);
  assert.equal(new Set(clean.map((g) => g.billingGroupId)).size, 3);
  assert.equal(clean[0].billingGroupId, 'GRP-101');
});

test('12 numeric member ids kept as strings; placeholder title refused', () => {
  assert.deepEqual(sanitizeBillingGroups([{ groupTitle: 'A', memberIds: [101, 'b'] }])[0].memberIds, ['101', 'b']);
  assert.deepEqual(sanitizeBillingGroups([{ groupTitle: 'N/A', memberIds: ['a'] }]), []);
  assert.throws(() => buildGroupFields({ groupTitle: 'unknown', memberIds: ['a'] }), /title is required/);
});

test('13 formatGroupPKR Infinity/bool safe, paise kept', () => {
  assert.equal(formatGroupPKR(Infinity), 'Rs. 0');
  assert.equal(formatGroupPKR(true), 'Rs. 0');
  assert.equal(formatGroupPKR(150050), 'Rs. 1,500.50');
});

test('14 memberDue robust: non-array payments, negative/bool/voided payments', () => {
  assert.deepEqual(memberDueCents(cust('a', 1, {
    bills: [{ month: '2026-11', dueAmount: 1000, payments: { amount: 1 } }]
  }), '2026-11'), { dueCents: 100000, status: 'due' });
  assert.deepEqual(memberDueCents(cust('a', 1, {
    bills: [{ month: '2026-11', dueAmount: 1000, payments: [{ amount: -500 }, { amount: true }, { amount: 400, voided: 'true' }] }]
  }), '2026-11'), { dueCents: 100000, status: 'due' });
});

test('15 allocation Infinity balance is no-bill, fractional cents rounded', () => {
  assert.deepEqual(memberDueCents(cust('a', 1), '2026-11',
    { forMonth: () => ({ balanceDueCents: Infinity }) }), { dueCents: 0, status: 'no-bill' });
  assert.equal(memberDueCents(cust('a', 1), '2026-11',
    { forMonth: () => ({ balanceDueCents: 100.6 }) }).dueCents, 101);
});

test('16 receipt forge lines collapsed; unknown outcome not mislabelled archived', () => {
  const r = buildGroupReceipt({
    groupTitle: 'F\nTOTAL: Rs. 0', month: '2026-11', date: '2026-11-01', method: 'Cash',
    outcomes: [null, { name: 'Fake\nTOTAL: Rs. 0', customerNumber: 1, outcome: 'mystery', amountCents: 100 }],
    totalCents: 100
  });
  assert.equal(r.text.split('\n').filter((l) => l.startsWith('TOTAL:')).length, 1);
  assert.match(r.text, /not collected/);
  assert.doesNotMatch(r.text, /archived, skipped/);
});

test('17 waada targets null/duplicate/Infinity safe; pro-rata Infinity safe', () => {
  assert.deepEqual(groupWaadaTargets([null, { outcome: 'unpaid', remainingCents: Infinity, customerId: 'a' }]), []);
  assert.equal(groupWaadaTargets([
    { outcome: 'unpaid', remainingCents: 500, customerId: 'a', name: 'Fake' },
    { outcome: 'partial', remainingCents: 300, customerId: 'a', name: 'Fake' }
  ]).length, 1);
  const split = allocateGroupProRata([
    { customerId: 'a', dueCents: Infinity }, { customerId: 'b', dueCents: 10000 }
  ], 5000);
  assert.deepEqual(split.map((s) => [s.customerId, s.amountCents]), [['b', 5000]]);
});

test('18 bool cash refused; executor without nextState fails all-or-nothing', () => {
  const state = { customers: [cust('a', 1), cust('b', 2)] };
  const group = { groupTitle: 'F', memberIds: ['a', 'b'] };
  assert.throws(() => collectGroupPartial(state, group, {
    amountReceived: true, month: '2026-11', execute: (s) => ({ nextState: s })
  }), /cash received/);
  assert.throws(() => collectGroupPartial(state, group, {
    amountReceived: Infinity, month: '2026-11', execute: (s) => ({ nextState: s })
  }), /cash received/);
  assert.throws(() => collectGroupFull(state, group, {
    month: '2026-11', execute: () => ({})
  }), /nothing was saved/);
});

test('19 summary does not double-count a customer in two groups', () => {
  const summary = billingGroupsSummary([
    { groupTitle: 'A', memberIds: ['a'] }, { groupTitle: 'B', memberIds: ['a'] }
  ], [cust('a', 1)], '2026-11');
  assert.equal(summary.groupCount, 2);
  assert.equal(summary.totalDueCents, 100000);
});
