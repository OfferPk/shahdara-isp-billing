import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../closed-period-posting.js';
import * as A from '../correction-approval.js';
import * as P from '../transaction-prefill.js';
function check(n, fn) { test('reaudit fix ' + n, () => { assert.equal(fn(), true); }); }
const closed = [{ month: '2026-09', closedDate: '2026-10-05', closedBy: 'Owner' }];
const entry = (o = {}) => ({ id: 'H-1', customer: 'Pattern Customer', kind: 'payment', intendedDate: '2026-09-20', amount: 1500, ...o });
const approval = { id: 'CA-1', correctionRef: 'CORR-1', approver: 'Owner', secondApprover: '', date: '2026-11-02', amountCents: 2000000 };
const getterRow = (base, key) => { const o = { ...base }; Object.defineProperty(o, key, { enumerable: true, get() { throw new Error('boom'); } }); return o; };

// 1 closed stored variants + fullwidth, validator strict
check(1, () => C.normalizeClosedPeriod({ month: '２０２６.０９', closedDate: '2026/10/05', closedBy: 'Owner' })?.month === '2026-09'
  && C.normalizeHeldEntry(entry({ intendedDate: '2026.09.20T00:00:00' }))?.intendedDate === '2026-09-20'
  && C.validGuardDate('2026.09.20') === null && C.validGuardMonth('2026/09') === null
  && C.checkGuardPosting([{ month: '2026/09', closedDate: '2026.10.05' }], '2026.09.20').blocked === true);
// 2 compound placeholder + tatweel/VS, Urdu preserved
check(2, () => C.normalizeHeldEntry(entry({ customer: 'N/A - unknown' })) === null
  && C.normalizeClosedPeriod({ month: '2026-09', closedDate: '2026-10-05', closedBy: '(none / not recorded)' }).closedBy === ''
  && C.normalizeHeldEntry(entry({ customer: 'Pattern\u0640 Customer\uFE0F' })).customer === 'Pattern Customer'
  && C.normalizeHeldEntry(entry({ customer: 'نامعلوم' })).customer === 'نامعلوم');
// 3 kind/status/state variants
check(3, () => C.normalizeHeldEntry(entry({ kind: 'Payment.' })).kind === 'payment'
  && C.normalizeHeldEntry(entry({ kind: 'correction-entry' })).kind === 'correction'
  && C.normalizeHeldEntry(entry({ status: 'held-for-review' })).status === 'held'
  && C.normalizeHeldEntry(entry({ status: undefined, state: 'on-hold' })).status === 'held');
// 4 getter row drop
check(4, () => { const list = C.normalizeHeldEntryList([getterRow(entry({ id: 'H-9' }), 'customer'), entry()]); return list.length === 1 && list[0].id === 'H-1'
  && C.normalizeClosedPeriodList([getterRow({ month: '2026-08', closedDate: '2026-09-05' }, 'month'), closed[0]]).length === 1; });
// 5 canonical duplicate month/id
check(5, () => C.normalizeClosedPeriodList([{ month: '2026.09', closedDate: '2026-10-05' }, closed[0]]).length === 1
  && C.normalizeHeldEntryList([entry({ id: 'H-01' }), entry({ id: 'Ｈ-1' })]).length === 1
  && C.findHeldEntry([entry({ id: 'H-01' })], 'h-1').id === 'H-01'
  && C.holdEntry(C.holdEntry([], closed, entry({ id: 'H-01' })), closed, entry({ id: 'H-1', amount: 9 })).length === 1);
// 6 closed money variants + separate fields
check(6, () => C.normalizeHeldEntry(entry({ amount: '1 500 Rs.' })).amountCents === 150000
  && C.normalizeHeldEntry(entry({ amount: '1500/-' })).amountCents === 150000
  && C.normalizeHeldEntry(entry({ amount: '0x10' })) === null
  && C.normalizeHeldEntry(entry({ amount: '1e3' })) === null
  && C.normalizeHeldEntry(entry({ amount: true })) === null
  && C.normalizeHeldEntry(entry({ amount: 1500, amountCents: 'garbage' })).amountCents === 150000
  && C.normalizeHeldEntry(entry({ amount: 'garbage', amountCents: '150 000' })).amountCents === 150000);
// 7 CSV pipe/percent + HTML quote + approve variant trail
check(7, () => { const csv = C.heldEntryCsv([entry({ customer: '|2+5' }), entry({ id: 'H-2', customer: '%2+5' })]);
  const held = C.holdEntry([], closed, entry());
  const posted = C.approveHeldEntry(held, closed, 'h-01', { approvalId: 'AP-1', approver: 'Owner', approvalDate: '2026.10.06', approvalNote: 'Late', postedToMonth: '2026/10' });
  return csv.includes("'|2+5") && csv.includes("'%2+5") && C.heldEntryHtml(entry({ customer: "O'Brien" })).includes('&#39;')
    && posted[0].status === 'posted' && posted[0].postedToMonth === '2026-10'; });
// 8 correction date/period stored variants, validator strict
check(8, () => A.normalizeCorrectionApproval({ ...approval, date: '2026.11.02T00:00:00' }).date === '2026-11-02'
  && A.validApprovalDate('2026.11.02') === false
  && A.approvalsForPeriod([approval], { from: '2026/11/01', to: '２０２６-１１-０３' }).length === 1);
// 9 correction compound placeholder
check(9, () => A.normalizeCorrectionApproval({ ...approval, approver: 'unknown - n/a' }) === null
  && A.normalizeCorrectionApproval({ ...approval, secondApprover: '(not recorded)' }).secondApprover === ''
  && A.normalizeCorrectionApproval({ ...approval, approver: 'نامعلوم' }).approver === 'نامعلوم'
  && A.normalizeCorrectionApproval({ ...approval, id: 'none / unknown' }) === null);
// 10 second approver same-person canonical
check(10, () => A.normalizeCorrectionApproval({ ...approval, approver: 'Owner  Khan', secondApprover: 'owner\u0640 khan.' }).secondApprover === ''
  && A.normalizeCorrectionApproval({ ...approval, approver: 'Owner', secondApprover: 'Ｏｗｎｅｒ' }).secondApprover === '');
// 11 canonical id/ref
check(11, () => A.normalizeCorrectionApprovalList([{ ...approval, id: 'CA-01' }, { ...approval, id: 'ｃａ-1' }]).length === 1
  && A.findCorrectionApproval([{ ...approval, id: 'CA-01' }], 'ca-1').id === 'CA-01'
  && A.approvalsForCorrection([{ ...approval, correctionRef: 'CORR-01' }], 'corr-1').length === 1
  && A.recordCorrectionApproval([{ ...approval, id: 'CA-01' }], { ...approval, id: 'CA-1' }) === null
  && A.removeCorrectionApproval([{ ...approval, id: 'CA-01' }], 'CA-1').length === 0);
// 12 correction money variants + separate
check(12, () => A.normalizeCorrectionApproval({ ...approval, amountCents: undefined, amount: '2 500 PKR' }).amountCents === 250000
  && A.normalizeCorrectionApproval({ ...approval, amountCents: 'garbage', amount: 2500 }).amountCents === 250000
  && A.normalizeCorrectionApproval({ ...approval, amountCents: '200 000', amount: 'garbage' }).amountCents === 200000
  && A.normalizeCorrectionApproval({ ...approval, amountCents: undefined, amount: '0x10' }).amountCents === null
  && A.normalizeCorrectionApproval({ ...approval, amountCents: true, amount: undefined }).amountCents === null);
// 13 correction getter row + bounds getter
check(13, () => { const list = A.normalizeCorrectionApprovalList([getterRow({ ...approval, id: 'CA-9' }, 'approver'), approval]);
  const bounds = {}; Object.defineProperty(bounds, 'from', { enumerable: true, get() { throw new Error('boom'); } });
  return list.length === 1 && A.approvalsForPeriod([approval], bounds).length === 1; });
// 14 tier limit variants + CSV/HTML
check(14, () => A.requiresSecondApprover(approval, '1 000 000') === true
  && A.requiresSecondApprover(approval, '２００００００') === false
  && A.approvalsMissingSecondApprover([approval], '۱,۰۰۰,۰۰۰').length === 1
  && A.correctionApprovalCsv([{ ...approval, approver: '|2+5' }]).includes("'|2+5")
  && A.correctionApprovalHtml({ ...approval, approver: "O'Brien" }, 0).includes('&#39;'));
// 15 prefill month variant + canonical duplicate one lookup
check(15, () => { let calls = 0; const r = P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026.09', dueAmount: null }, { month: '2026/09', dueAmount: 2000 }] },
  { forMonth: (id, m) => { calls++; return m === '2026-09' ? { balanceDueCents: 150000 } : null; } });
  return r.month === '2026-09' && r.billAmount === 2000 && calls === 1; });
// 16 prefill money variants
check(16, () => { const r = P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: '2 000 Rs' }] },
  { forMonth: () => ({ balanceDueCents: '150 000' }) });
  const bad = P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: '0x10' }] },
  { forMonth: () => ({ balanceDueCents: '1e5' }) });
  return r.amount === 1500 && r.billAmount === 2000 && bad === null; });
// 17 balance cents/rupees separate
check(17, () => P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: 2000 }] },
    { forMonth: () => ({ balanceDueCents: 'garbage', balanceDue: '1 500' }) }).amount === 1500
  && P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-09', dueAmount: 2000 }] },
    { forMonth: () => ({ balanceDueCents: 150000, balanceDue: 'garbage' }) }).amount === 1500);
// 18 voided status/state/haan, false/nahi live
check(18, () => { const r = P.oldestOpenBillPrefill({ id: 'C1', bills: [
    { month: '2026-07', dueAmount: 1000, status: 'Voided.' },
    { month: '2026-08', dueAmount: 1000, voided: 'haan' },
    { month: '2026-09', dueAmount: 1500, voided: 'nahi' },
  ] }, { forMonth: () => ({ balanceDueCents: 150000 }) }); return r.month === '2026-09'; });
// 19 getter bill/summary + forMonth throw skip
check(19, () => { const bills = [getterRow({ month: '2026-08', dueAmount: 1000 }, 'month'), { month: '2026-09', dueAmount: 1500 }];
  const r = P.oldestOpenBillPrefill({ id: 'C1', bills }, { forMonth: () => ({ balanceDueCents: 150000 }) });
  const r2 = P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-08', dueAmount: 1000 }, { month: '2026-09', dueAmount: 1500 }] },
    { forMonth: (id, m) => { if (m === '2026-08') throw new Error('boom'); return { balanceDueCents: 150000 }; } });
  const summary = {}; Object.defineProperty(summary, 'balanceDueCents', { enumerable: true, get() { throw new Error('boom'); } });
  const r3 = P.oldestOpenBillPrefill({ id: 'C1', bills: [{ month: '2026-08', dueAmount: 1000 }, { month: '2026-09', dueAmount: 1500 }] },
    { forMonth: (id, m) => m === '2026-08' ? summary : { balanceDueCents: 150000 } });
  return r.month === '2026-09' && r2.month === '2026-09' && r3.month === '2026-09'; });
// 20 line template spacing + stored month + amount suffix + labels getter
check(20, () => { const labels = {}; Object.defineProperty(labels, 'line', { enumerable: true, get() { throw new Error('boom'); } });
  return P.transactionPrefillLineText({ amount: '1 500 Rs', month: '2026.09' }, 'Bill { month }: PKR { amount } open').includes('2026-09')
    && P.transactionPrefillLineText({ amount: '1 500 Rs', month: '2026.09' }, 'Bill { month }: PKR { amount } open').includes('1,500')
    && P.transactionPrefillLineHtml({ amount: 1500, month: '2026-09' }, labels).includes('1,500'); });

