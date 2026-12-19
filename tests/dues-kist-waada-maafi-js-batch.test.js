import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePlansForBilledLines, billKistTotal, buildKistProgress,
  createInstallmentPlan, kistLineLabel, sanitizeInstallmentPlan,
  sanitizeKistLine,
} from '../installment-plan.js';
import {
  normalizePromisePaymentLink, openPromisesForCustomer,
  paymentFulfillingPromise, promiseLinkReceiptRef,
  promisePaymentLinkLineText, promisePaymentLinkSelectOptions,
} from '../promise-payment-link.js';
import {
  WAIVER_REASON_STARTERS, normalizeWaiverReason, waiverReasonCsv,
  waiverReasonHtml, waiverReasonText, waiverReasonAllHtml,
  waiverReasonsForCategory, waiversForReason,
} from '../waiver-reason.js';

// Pattern-fake fixtures only; no real customer data.
const plan = { id: 'p1', itemTitle: 'Router', totalAmount: 3000, downPayment: 0, monthlyKist: 1000, totalMonths: 3, monthsBilled: 1, monthsPaid: 0, startDate: null };
const prom = (o = {}) => ({ id: 'CP-1', customer: 'Customer One', amountPromised: 3000, promisedDate: '2026-11-10', paidDate: '', ...o });

test('1 kist strict money spoof refused, plain/Urdu string reads', () => {
  assert.equal(sanitizeInstallmentPlan({ ...plan, totalAmount: true }), null);
  assert.equal(sanitizeInstallmentPlan({ ...plan, totalAmount: [3000] }), null);
  assert.equal(sanitizeInstallmentPlan({ ...plan, monthlyKist: '0x3e8' }), null);
  assert.equal(sanitizeInstallmentPlan({ ...plan, downPayment: '1e3' }), null);
  assert.equal(sanitizeInstallmentPlan({ ...plan, totalAmount: '۳۰۰۰' }).totalAmount, 3000);
});
test('2 kist line bounds and zero-round refused', () => {
  assert.equal(sanitizeKistLine({ planId: 'p1', installmentNumber: 9, totalMonths: 3, amount: 1000 }), null);
  assert.equal(sanitizeKistLine({ planId: 'p1', installmentNumber: 1, totalMonths: 3, amount: 0.001 }), null);
  assert.equal(sanitizeKistLine({ planId: ' p1 ', installmentNumber: 1, totalMonths: 3, amount: 1000, itemTitle: 'Rout\ner' }).planId, 'p1');
});
test('3 bill kist total: lines are truth, stored is legacy fallback', () => {
  const line = { planId: 'p1', installmentNumber: 1, totalMonths: 3, amount: 1000 };
  assert.equal(billKistTotal({ kistTotal: 9999, kistLines: [line] }), 1000);
  assert.equal(billKistTotal({ kistTotal: true, kistLines: [line] }), 1000);
  assert.equal(billKistTotal({ kistTotal: 1000, kistLines: [] }), 1000);
});
test('4 create over-kist and months spoof refused', () => {
  for (const inp of [
    { itemTitle: 'R', totalAmount: 3000, totalMonths: 3, monthlyKist: 4000 },
    { itemTitle: 'R', totalAmount: 3000, totalMonths: true },
    { itemTitle: 'R', totalAmount: 3000, totalMonths: '0x3' },
    { itemTitle: 'R', totalAmount: true, totalMonths: 3 },
  ]) assert.throws(() => createInstallmentPlan(inp));
  assert.equal(createInstallmentPlan({ itemTitle: 'R', totalAmount: '3000', totalMonths: '3' }).monthlyKist, 1000);
});
test('5 advance duplicate/invalid lines never double-advance', () => {
  const line = { planId: 'p1', installmentNumber: 2, totalMonths: 3, amount: 1000 };
  const out = advancePlansForBilledLines([plan], [line, line, { planId: 'p1', installmentNumber: 9, totalMonths: 3, amount: 1000 }]);
  assert.equal(out[0].monthsBilled, 2);
});
test('6 progress duplicate bills count once; payoff date alone settles nothing', () => {
  const billRow = { month: '2026-10', kistLines: [{ planId: 'p1', installmentNumber: 1, totalMonths: 3, amount: 1000 }] };
  const c = { id: 'c1', installmentPlans: [{ ...plan, monthsBilled: 2 }], bills: [billRow, billRow] };
  assert.equal(buildKistProgress(c, { forMonth: () => ({ balanceDueCents: 0 }) }).plans[0].monthsPaid, 1);
  const spoof = buildKistProgress({ id: 'c1', installmentPlans: [{ ...plan, payoffDate: '2026-10-20' }], bills: [] });
  assert.equal(spoof.plans[0].remainingAmount, 3000);
});
test('7 kist identity/text clean and month cap', () => {
  assert.equal(sanitizeInstallmentPlan({ ...plan, id: ' p1 ' }).id, 'p1');
  assert.equal(sanitizeInstallmentPlan({ ...plan, itemTitle: 'Rout\ner\u200b' }).itemTitle, 'Rout er');
  assert.equal(sanitizeInstallmentPlan({ ...plan, totalMonths: 100000 }), null);
  assert.equal(sanitizeInstallmentPlan({ ...plan, payoffPaymentId: ' pay-1 ' }).payoffPaymentId, 'pay-1');
});
test('8 kist label sanitized', () => {
  assert.equal(kistLineLabel({ planId: 'p1', installmentNumber: 9, totalMonths: 3, amount: 1000, itemTitle: 'R' }), '');
  assert.equal(kistLineLabel({ installmentNumber: 'x', totalMonths: 3, itemTitle: 'R' }), '');
  assert.equal(kistLineLabel({ planId: 'p1', installmentNumber: 1, totalMonths: 3, amount: 1000, itemTitle: 'Rout\ner' }), 'Kist 1/3: Rout er');
  assert.equal(kistLineLabel({ installmentNumber: 1, totalMonths: 3, itemTitle: 'Router' }), 'Kist 1/3: Router');
});
test('9 promise text control/zero-width clean', () => {
  assert.equal(normalizePromisePaymentLink({ promiseId: 'CP-\u200b1001', date: '2026-11-10' }, '2026-10-15').promiseId, 'CP-1001');
  assert.equal(normalizePromisePaymentLink({ promiseId: '\u200b', date: '2026-11-10' }, '2026-10-15'), null);
});
test('10 promise amount strict', () => {
  for (const a of [true, [3000], '0xbb8', '3e3', 0.001]) {
    assert.deepEqual(openPromisesForCustomer([prom({ amountPromised: a })], 'Customer One'), []);
  }
  assert.equal(openPromisesForCustomer([prom({ amountPromised: '۳۰۰۰' })], 'Customer One').length, 1);
});
test('11 promise invalid paidDate never re-offered', () => {
  assert.deepEqual(openPromisesForCustomer([prom({ paidDate: 'garbage' })], 'Customer One'), []);
  assert.deepEqual(openPromisesForCustomer([prom({ paidDate: '2026-02-30' })], 'Customer One'), []);
});
test('12 open promises duplicate id dedupe', () => {
  assert.equal(openPromisesForCustomer([prom(), prom({ promisedDate: '2026-11-12' })], 'Customer One').length, 1);
});
test('13 picker paid/duplicate excluded, selected falls back to blank', () => {
  const html = promisePaymentLinkSelectOptions([prom(), prom(), prom({ id: 'CP-2', paidDate: '2026-11-09' })], 'CP-9');
  assert.equal((html.match(/<option/g) || []).length, 2);
  assert.ok(html.startsWith('<option value="" selected>'));
});
test('14 fulfilling voided variants and damaged date never win', () => {
  const rows = [
    { paymentId: 'p1', date: '2026-11-09', voided: 'true', promiseLink: { promiseId: 'CP-1', date: '2026-11-09' } },
    { paymentId: 'p2', date: 'garbage', promiseLink: { promiseId: 'CP-1', date: '2026-11-10' } },
    { paymentId: 'p3', date: '2026-11-11', promiseLink: { promiseId: 'CP-1', date: '2026-11-11' } },
  ];
  assert.equal(paymentFulfillingPromise('CP-1', rows).paymentId, 'p3');
  assert.equal(paymentFulfillingPromise('CP-1', [
    { paymentId: 'p9', date: '2026-11-09', status: 'void', promiseLink: { promiseId: 'CP-1', date: '2026-11-09' } },
  ]), null);
});
test('15 receipt ref fallback and line strict', () => {
  assert.equal(promiseLinkReceiptRef({ receiptNumber: '', permanentReceiptNumber: 'RCPT-1' }), 'RCPT-1');
  assert.equal(promiseLinkReceiptRef({ receiptNumber: {} }), '');
  assert.equal(promisePaymentLinkLineText({ promiseId: 'CP-1', date: '2026-11-10' }, { amount: -5, date: 'garbage' }), 'Fulfils promise CP-1');
});
test('16 waiver code format and text clean', () => {
  assert.equal(normalizeWaiverReason({ code: 'FREE TEXT', meaning: 'x', category: 'y' }), null);
  assert.equal(normalizeWaiverReason({ code: 'HARDSHIP', meaning: 'Hard\ntimes\u200b', category: 'hardship' }).meaning, 'Hard times');
  assert.equal(normalizeWaiverReason({ code: 'X'.repeat(40), meaning: 'x', category: 'y' }), null);
});
test('17 waiver starters frozen', () => {
  assert.equal(Object.isFrozen(WAIVER_REASON_STARTERS), true);
  assert.equal(Object.isFrozen(WAIVER_REASON_STARTERS[0]), true);
});
test('18 waiver text/html sanitized entry', () => {
  assert.equal(waiverReasonText({ code: 'X' }), 'No waiver reason.');
  assert.equal(waiverReasonHtml({ meaning: 'x' }), '<p>No waiver reason.</p>');
  assert.ok(!waiverReasonAllHtml([{ code: 'X' }]).includes('undefined'));
});
test('19 waiver csv formula guard', () => {
  const csv = waiverReasonCsv([{ code: 'HARDSHIP', meaning: '=2+5', category: '@cmd' }]);
  assert.ok(csv.includes("'=2+5") && csv.includes("'@cmd"));
});
test('20 waiver count code clean and invalid wanted', () => {
  assert.equal(waiversForReason([{ id: 'W-1', reasonCode: ' hardship\u200b ' }], 'HARDSHIP').length, 1);
  assert.deepEqual(waiversForReason([{ id: 'W-1', reasonCode: 'FREE TEXT' }], 'FREE TEXT'), []);
  assert.deepEqual(waiverReasonsForCategory(WAIVER_REASON_STARTERS, '\u200b'), []);
});
