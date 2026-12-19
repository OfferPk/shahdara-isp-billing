import test from 'node:test';
import assert from 'node:assert/strict';
import { validGuardDate, validGuardMonth, checkGuardPosting, normalizeClosedPeriod, normalizeHeldEntry, findHeldEntry, holdEntry, approveHeldEntry, heldEntryCsv } from '../closed-period-posting.js';
import { validApprovalDate, normalizeCorrectionApproval, approvalsForPeriod, approvalsMissingSecondApprover, correctionApprovalText, correctionApprovalCsv } from '../correction-approval.js';
import { oldestOpenBillPrefill, transactionPrefillLineText, transactionPrefillLineHtml } from '../transaction-prefill.js';

const closed = [{ month: '2026-09', closedDate: '2026-10-05', closedBy: 'Owner' }];
const entry = (o = {}) => ({ id: 'H-1', customer: 'Pattern Customer', kind: 'payment', intendedDate: '2026-09-20', amount: 1500, ...o });
const approval = { id: 'CA-1', correctionRef: 'CORR-1', approver: 'Owner', secondApprover: '', date: '2026-11-02', amountCents: 2000000 };

test('closed: Urdu/Arabic digits fold in dates, months and the guard check', () => {
  assert.equal(validGuardDate('۲۰۲۶-۰۹-۲۰'), '2026-09-20');
  assert.equal(validGuardMonth('٢٠٢٦-٠٩'), '2026-09');
  assert.equal(checkGuardPosting(closed, '۲۰۲۶-۰۹-۲۰').blocked, true);
});
test('closed: numeric id and kind/status case canonicalise', () => {
  const e = normalizeHeldEntry(entry({ id: 123, kind: 'Payment', status: 'Held' }));
  assert.equal(e.id, '123'); assert.equal(e.kind, 'payment');
  assert.equal(findHeldEntry([e], 123).id, '123');
});
test('closed: amount string parses, blank is missing, measured zero stays zero', () => {
  assert.equal(normalizeHeldEntry(entry({ amount: '۱,۵۰۰' })).amountCents, 150000);
  assert.equal(normalizeHeldEntry(entry({ amount: '  ' })).amountCents, null);
  assert.equal(normalizeHeldEntry(entry({ amount: 0 })).amountCents, 0);
});
test('closed: placeholder customer/approver/closedBy read as empty', () => {
  assert.equal(normalizeHeldEntry(entry({ customer: '—' })), null);
  assert.equal(normalizeClosedPeriod({ month: '2026-09', closedDate: '2026-10-05', closedBy: 'Unknown' }).closedBy, '');
  const held = holdEntry([], closed, entry());
  assert.equal(approveHeldEntry(held, closed, 'H-1', { approvalId: 'AP-1', approver: 'N/A', approvalDate: '2026-10-06', approvalNote: 'Late', postedToMonth: '2026-10' })[0].status, 'held');
});
test('closed: tampered posted row demotes and original date is forced', () => {
  const e = normalizeHeldEntry(entry({ status: 'posted', originalDateNoted: '2020-01-01' }));
  assert.equal(e.status, 'held'); assert.equal(e.originalDateNoted, '2026-09-20'); assert.equal(e.postedToMonth, null);
});
test('closed: CSV formula guard on strings only, CR quoted', () => {
  const csv = heldEntryCsv([entry({ customer: '=2+5', amount: -5 })]);
  assert.ok(csv.includes("'=2+5")); assert.ok(csv.includes(',-500,'));
  assert.ok(heldEntryCsv([entry({ customer: 'A\rB' })]).includes('"A\rB"'));
});
test('closed: approval before the intended date or month is refused', () => {
  const held = holdEntry([], closed, entry());
  assert.equal(approveHeldEntry(held, closed, 'H-1', { approvalId: 'AP-1', approver: 'Owner', approvalDate: '2026-09-01', approvalNote: 'Late', postedToMonth: '2026-10' })[0].status, 'held');
  assert.equal(approveHeldEntry(held, closed, 'H-1', { approvalId: 'AP-1', approver: 'Owner', approvalDate: '2026-10-06', approvalNote: 'Late', postedToMonth: '2026-08' })[0].status, 'held');
});
test('correction: fractional amountCents rounds, never inflates 100x', () => {
  assert.equal(normalizeCorrectionApproval({ ...approval, amountCents: 150050.6 }).amountCents, 150051);
});
test('correction: amount string parses, blank amount is missing', () => {
  assert.equal(normalizeCorrectionApproval({ ...approval, amountCents: undefined, amount: '۲,۵۰۰' }).amountCents, 250000);
  assert.equal(normalizeCorrectionApproval({ ...approval, amountCents: '', amount: ' ' }).amountCents, null);
});
test('correction: placeholder approver/second approver read as empty', () => {
  assert.equal(normalizeCorrectionApproval({ ...approval, approver: '—' }), null);
  assert.equal(approvalsMissingSecondApprover([{ ...approval, secondApprover: 'Unknown' }], 1000000).length, 1);
});
test('correction: the same person cannot be their own second approver', () => {
  assert.equal(normalizeCorrectionApproval({ ...approval, secondApprover: ' owner ' }).secondApprover, '');
  assert.equal(approvalsMissingSecondApprover([{ ...approval, secondApprover: 'OWNER' }], 1000000).length, 1);
});
test('correction: Urdu-digit dates and period bounds fold', () => {
  assert.equal(validApprovalDate(' ۲۰۲۶-۱۱-۰۲ '), true);
  assert.equal(approvalsForPeriod([approval], { from: '۲۰۲۶-۱۱-۰۱', to: '2026-11-03' }).length, 1);
});
test('correction: CSV formula guard and CR quoting', () => {
  assert.ok(correctionApprovalCsv([{ ...approval, approver: '+2+5' }]).includes("'+2+5"));
  assert.ok(correctionApprovalCsv([{ ...approval, approver: 'A\rB' }]).includes('"A\rB"'));
});
test('correction: null period bounds, object approver, paisa format', () => {
  assert.equal(approvalsForPeriod([approval], null).length, 1);
  assert.equal(normalizeCorrectionApproval({ ...approval, approver: {} }), null);
  assert.ok(correctionApprovalText({ ...approval, amountCents: 150050 }, 0).includes('PKR 1,500.50'));
});
test('prefill: numeric customer id canonicalises for the lookup', () => {
  const r = oldestOpenBillPrefill({ id: 123, bills: [{ month: '2026-09', dueAmount: 1500 }] },
    { forMonth: (id) => (id === '123' ? { balanceDueCents: 150000 } : null) });
  assert.equal(r.amount, 1500);
});
test('prefill: Urdu-digit bill month folds to the canonical month', () => {
  const r = oldestOpenBillPrefill({ id: 'C1', bills: [{ month: ' ۲۰۲۶-۰۹ ', dueAmount: 1500 }] },
    { forMonth: (id, m) => (m === '2026-09' ? { balanceDueCents: 150000 } : null) });
  assert.equal(r.month, '2026-09');
});
test('prefill: duplicate month looks up outstanding once, priced duplicate names amount', () => {
  let calls = 0;
  const r = oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: null }, { month: '2026-09', dueAmount: 2000 }] },
    { forMonth: () => { calls += 1; return { balanceDueCents: 150000 }; } });
  assert.equal(r.amount, 1500); assert.equal(r.billAmount, 2000); assert.equal(calls, 1);
});
test('prefill: voided spellings skip, false stays live', () => {
  const r = oldestOpenBillPrefill({ id: 'C1', bills: [
    { month: '2026-08', dueAmount: 1000, voided: 'true' },
    { month: '2026-09', dueAmount: 1500, voided: 'false' },
  ] }, { forMonth: (id, m) => ({ balanceDueCents: m === '2026-08' ? 100000 : 150000 }) });
  assert.equal(r.month, '2026-09');
});
test('prefill: string balance/due parse, blank balance is missing not zero-open', () => {
  const r = oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: '۲,۰۰۰' }] },
    { forMonth: () => ({ balanceDueCents: '۱۵۰,۰۰۰' }) });
  assert.equal(r.amount, 1500); assert.equal(r.billAmount, 2000);
  assert.equal(oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: '' }] },
    { forMonth: () => ({ balanceDueCents: ' ' }) }), null);
});
test('prefill: null labels, boolean amount refused, Urdu string amount ok', () => {
  assert.ok(transactionPrefillLineHtml({ amount: 1500, month: '2026-09' }, null).includes('1,500'));
  assert.equal(transactionPrefillLineText({ amount: true, month: '2026-09' }), '');
  assert.ok(transactionPrefillLineText({ amount: '۱,۵۰۰', month: '2026-09' }).includes('1,500'));
});
