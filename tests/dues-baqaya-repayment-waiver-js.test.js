// Dues manual-baqaya/repayment-plan/late-fee-waiver re-audit JS batch.
// Synthetic dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { totalOutstandingFigures, manualBaqayaCardBadgeMarkup, additionalPendingControlsMarkup, manualBaqayaSectionMarkup } from '../manual-baqaya.js';
import { normalizeRepaymentAmount, isValidRepaymentDate, normalizeRepaymentPlan, normalizeRepaymentPlans, findRepaymentPlan, canCloseRepaymentPlan, validateRepaymentPlan, normalizeRepaymentInstalment, recordInstalmentPayment, repaymentPlanHtml } from '../repayment-plan.js';
import { sanitizeWaivedLateFeeStamp, lateFeeWaiverOf, planLateFeeWaiver, restoreWaivedLateFee, lateFeeWaiverRefusal } from '../late-fee-waiver.js';

const cust = (extra = {}) => ({ id: 'C-1', bills: [{ month: '2026-11' }], manualBaqaya: [{ id: 'MBQ-101', amount: 1500, date: '2026-11-05', note: 'dummy' }], ...extra });
const alloc = (v) => ({ forMonth: () => ({ balanceDueCents: v }) });

test('1 baqaya cents grouping/fullwidth/arabic separator, absurd refused, sub-cent rounded', () => {
  assert.equal(totalOutstandingFigures(cust({ manualBaqaya: [] }), alloc('1,500.00')).billDuesCents, 1500);
  assert.equal(totalOutstandingFigures(cust({ manualBaqaya: [] }), alloc('１５００００')).billDuesCents, 150000);
  assert.equal(totalOutstandingFigures(cust({ manualBaqaya: [] }), alloc('1500٫50')).billDuesCents, 1501);
  assert.equal(totalOutstandingFigures(cust({ manualBaqaya: [] }), alloc(1e20)).billDuesCents, 0);
  assert.equal(totalOutstandingFigures(cust({ manualBaqaya: [] }), alloc(100.5)).billDuesCents, 101);
});
test('2 baqaya month canonical single-digit/fullwidth dedupe, invalid month skipped', () => {
  const c = { id: 'C-1', bills: [{ month: '2026-11' }, { month: '2026-11 ' }, { month: '２０２６-１１' }, { month: '2026-13' }, { month: '0000-11' }], manualBaqaya: [] };
  assert.equal(totalOutstandingFigures(c, alloc(50000)).billDuesCents, 50000);
  const c2 = { id: 'C-1', bills: [{ month: '2026-1' }], manualBaqaya: [] };
  assert.equal(totalOutstandingFigures(c2, { forMonth: (id, m) => ({ balanceDueCents: m === '2026-01' ? 700 : 0 }) }).billDuesCents, 700);
});
test('3 baqaya deleted/free/archived flag shapes', () => {
  for (const v of ['true', 1, 'yes']) assert.equal(manualBaqayaCardBadgeMarkup(cust({ deleted: v })), '');
  for (const v of ['true', 1, 'yes']) assert.equal(manualBaqayaCardBadgeMarkup(cust({ isFreeConnection: v })), '');
  assert.notEqual(additionalPendingControlsMarkup(cust({ archived: 'false' })), '');
  assert.equal(additionalPendingControlsMarkup(cust({ archived: 'true' })), '');
});
test('4 baqaya getter/alloc safety', () => {
  assert.equal(totalOutstandingFigures(cust(), { forMonth() { throw new Error('x'); } }).manualBaqayaCents, 150000);
  const c = cust(); Object.defineProperty(c, 'bills', { get() { throw new Error('x'); } });
  assert.equal(totalOutstandingFigures(c, alloc(500)).totalCents, 150000);
});
test('5 baqaya note bidi stripped, placeholder note hidden', () => {
  const html = manualBaqayaSectionMarkup(cust({ manualBaqaya: [{ id: 'MBQ-101', amount: 100, date: '2026-11-05', note: 'ali\u202eevil' }] }));
  assert.ok(!html.includes('\u202e'));
  const html2 = manualBaqayaSectionMarkup(cust({ manualBaqaya: [{ id: 'MBQ-101', amount: 100, date: '2026-11-05', note: 'unknown' }] }));
  assert.ok(!html2.includes('manual-baqaya-note'));
});
test('6 baqaya entry year-0000 date shown as written', () => {
  const html = manualBaqayaSectionMarkup(cust({ manualBaqaya: [{ id: 'MBQ-101', amount: 100, date: '0000-01-01', note: '' }] }));
  assert.ok(html.includes('0000-01-01')); assert.ok(!html.includes('Jan 1, 1'));
});
test('7 repayment amount/paid grouping urdu fullwidth arabic, absurd refused', () => {
  assert.equal(normalizeRepaymentAmount('3,000'), 3000);
  assert.equal(normalizeRepaymentAmount('۳۰۰۰'), 3000);
  assert.equal(normalizeRepaymentAmount('３０００'), 3000);
  assert.equal(normalizeRepaymentAmount('3000٫50'), 3000.5);
  assert.equal(normalizeRepaymentAmount(1e20), null);
  assert.equal(normalizeRepaymentInstalment({ dueDate: '2026-12-01', amount: 3000, paidAmount: '۱,۵۰۰' }, 1).paidAmount, 1500);
});
test('8 repayment date digit fold, year 0000 refused', () => {
  assert.equal(isValidRepaymentDate('۲۰۲۶-۱۲-۰۱'), true);
  assert.equal(isValidRepaymentDate('２０２６-１２-０１'), true);
  assert.equal(isValidRepaymentDate('0000-01-01'), false);
  assert.equal(normalizeRepaymentPlan({ customerId: 'C1', arrearsBalance: 100, agreedAt: '۲۰۲۶-۱۲-۰۱', instalments: [{ dueDate: '۲۰۲۶-۱۲-۰۱', amount: 100 }] }).instalments[0].dueDate, '2026-12-01');
});
test('9 repayment placeholder/bidi identity refused or stripped', () => {
  assert.equal(normalizeRepaymentPlan({ customerId: 'unknown', arrearsBalance: 100, instalments: [] }), null);
  assert.equal(normalizeRepaymentPlan({ id: 'tbd', customerId: 'C1', arrearsBalance: 100, instalments: [] }).id, '');
  assert.equal(normalizeRepaymentPlan({ customerId: 'C\u202e1', arrearsBalance: 100, instalments: [] }).customerId, 'C1');
});
test('10 repayment canonical id dedupe/find', () => {
  const plans = [{ id: 'P-001', customerId: 'C-001', arrearsBalance: 100, instalments: [] }, { id: 'p-1', customerId: 'c-1', arrearsBalance: 100, instalments: [] }];
  assert.equal(normalizeRepaymentPlans(plans).length, 1);
  assert.equal(findRepaymentPlan(plans, 'ｐ-００１').id, 'P-001');
});
test('11 repayment status aliases closed, placeholder reason not a reason', () => {
  for (const s of ['done', 'completed', 'close', 'بند']) assert.equal(normalizeRepaymentPlan({ customerId: 'C1', arrearsBalance: 100, status: s, instalments: [] }).status, 'closed');
  assert.equal(canCloseRepaymentPlan({ customerId: 'C1', arrearsBalance: 100, instalments: [{ dueDate: '2026-12-01', amount: 100 }] }, '—'), false);
});
test('12 repayment duplicate due dates flagged', () => {
  const v = validateRepaymentPlan({ customerId: 'C1', arrearsBalance: 200, instalments: [{ dueDate: '2026-12-01', amount: 100 }, { dueDate: '2026-12-01', amount: 100 }] });
  assert.equal(v.valid, false); assert.ok(v.issues.some((i) => /duplicate/i.test(i)));
});
test('13 repayment getter safety plan/instalment/names', () => {
  const p = { customerId: 'C1', arrearsBalance: 100 }; Object.defineProperty(p, 'instalments', { get() { throw new Error('x'); } });
  assert.deepEqual(normalizeRepaymentPlan(p).instalments, []);
  const i = { dueDate: '2026-12-01' }; Object.defineProperty(i, 'amount', { get() { throw new Error('x'); } });
  assert.equal(normalizeRepaymentPlan({ customerId: 'C1', arrearsBalance: 100, instalments: [i, { dueDate: '2026-12-01', amount: 100 }] }).instalments.length, 1);
  const names = {}; Object.defineProperty(names, 'C1', { get() { throw new Error('x'); } });
  assert.ok(repaymentPlanHtml([{ id: 'P1', customerId: 'C1', arrearsBalance: 100, instalments: [{ dueDate: '2026-12-01', amount: 100 }] }], { names }).includes('C1'));
});
test('14 repayment sequence digit fold', () => {
  const r = recordInstalmentPayment({ customerId: 'C1', arrearsBalance: 200, instalments: [{ dueDate: '2026-12-01', amount: 100 }, { dueDate: '2027-01-01', amount: 100 }] }, '２', 50);
  assert.equal(r.applied, 50); assert.equal(r.plan.instalments[1].paidAmount, 50);
});
test('15 repayment display lakh figure, placeholder/bidi name fallback', () => {
  const html = repaymentPlanHtml([{ id: 'P1', customerId: 'C1', arrearsBalance: 150000, instalments: [{ dueDate: '2026-12-01', amount: 150000 }] }], { names: { C1: 'unknown' }, today: '2026-12-02' });
  assert.ok(html.includes('1,50,000')); assert.ok(!html.includes('unknown'));
  const html2 = repaymentPlanHtml([{ id: 'P1', customerId: 'C1', arrearsBalance: 100, instalments: [{ dueDate: '2026-12-01', amount: 100 }] }], { names: { C1: 'ali\u202eevil' } });
  assert.ok(!html2.includes('\u202e'));
});
test('16 waiver stamp month/fee fold grouping, year 0000 refused', () => {
  assert.deepEqual(sanitizeWaivedLateFeeStamp({ month: '２０２６-１１', lateFee: '1,500' }).month, '2026-11');
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-11', lateFee: '1,500' }).lateFee, 1500);
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '0000-11', lateFee: 150 }), null);
});
test('17 waiver appliedAt offset range, reason bidi/placeholder cleaned', () => {
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-11', lateFee: 150, lateFeeAppliedAt: '2026-11-05T10:00+99:99' }), null);
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-11', lateFee: 150, lateFeeReason: 'ali\u202eevil\t x' }).lateFeeReason, 'alievil x');
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-11', lateFee: 150, lateFeeReason: 'unknown' }).lateFeeReason, '');
});
test('18 waiver getter safety', () => {
  const p = { lateFeeWaived: true, waivedAmount: 150 }; Object.defineProperty(p, 'waivedLateFee', { get() { throw new Error('x'); } });
  assert.equal(lateFeeWaiverOf(p), null);
  const plan = {}; Object.defineProperty(plan, 'reason', { get() { throw new Error('x'); } });
  assert.ok(lateFeeWaiverRefusal(plan).includes('cannot be waived'));
});
test('19 waiver plan cents grouping/fullwidth', () => {
  const r = planLateFeeWaiver({ bill: { month: '2026-11', lateFee: 150 }, balanceDueCents: '315,000', lateFeeCents: '１５,０００', paymentAmountCents: '300,000' });
  assert.equal(r.eligible, true);
});
test('20 waiver restore canonical id/month, junk fee never clobbered', () => {
  const pay = { lateFeeWaived: true, waivedAmount: 150, waivedLateFee: { month: '2026-11', lateFee: 150, lateFeeAppliedAt: null, lateFeeReason: '' } };
  assert.equal(restoreWaivedLateFee({ customers: [{ id: 'C-1', bills: [{ month: '۲۰۲۶-۱۱', lateFee: 0 }] }] }, 'C-001', pay).restored, true);
  assert.equal(restoreWaivedLateFee({ customers: [{ id: 'C-1', bills: [{ month: '2026-11', lateFee: 'abc' }] }] }, 'C-1', pay).restored, false);
  assert.equal(restoreWaivedLateFee({ customers: [{ id: 'C-1', bills: [{ month: '2026-11', lateFee: -50 }] }] }, 'C-1', pay).restored, false);
});
