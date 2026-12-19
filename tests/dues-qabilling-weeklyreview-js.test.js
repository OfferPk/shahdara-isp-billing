import test from 'node:test';
import assert from 'node:assert/strict';
import { auditBillingCorrectness as A, generateBillingAuditCsv as CSV, getSavedBillingAuditRecords as getSaved, saveBillingAuditRecord as saveRec, renderBillingCorrectnessSvg as SVG, generateBillingAuditHtml as HTML } from '../qa-billing-correctness.js';
import { normalizeWeeklyReview as NW, weeklyReviewCsv as WCSV } from '../weekly-review.js';
// Pattern-fake data only.
const REF = new Date('2026-11-13T12:00:00+05:00');
const cust = (o = {}) => ({ id: 'c1', customerNumber: 1, name: 'TEST ONE', monthlySellingAmount: 3000, billingStartMonth: '2026-01', bills: [], archived: false, serviceStatus: 'active', ...o });
const bill = (o = {}) => ({ id: 'b1', month: '2026-11', dueAmount: 3000, dueDate: '2026-11-05', payments: [], ...o });
const pay = (o = {}) => ({ id: 'p1', date: '2026-11-06', amount: 1000, method: 'cash', ...o });

test('Q1 damaged null customer/bill/payment rows never crash the audit', () => {
  assert.equal(A({ customers: [null, cust({ bills: [null, bill({ payments: [null, pay()] })] })] }, REF).totalCollectedAmount, 1000);
});
test('Q2 voided spellings are not collection, voided false stays live', () => {
  const a = A({ customers: [cust({ bills: [bill({ payments: [pay({ voided: 'true' }), pay({ id: 'p2', voided: 1 }), pay({ id: 'p3', voided: 'false', amount: 500 })] })] })] }, REF);
  assert.equal(a.totalCollectedAmount, 500);
});
test('Q3 duplicate payment id is collected once', () => {
  assert.equal(A({ customers: [cust({ bills: [bill({ payments: [pay(), pay()] })] })] }, REF).totalCollectedAmount, 1000);
});
test('Q4 duplicate bill month for one customer is billed once', () => {
  assert.equal(A({ customers: [cust({ bills: [bill(), bill({ id: 'b2' })] })] }, REF).totalBilledAmount, 3000);
});
test('Q5 dueAmount is type-strict: bool/hex/array are unpriced, never billed', () => {
  const a = A({ customers: [cust({ bills: [bill({ dueAmount: true }), bill({ id: 'b2', month: '2026-10', dueDate: '2026-10-05', dueAmount: '0xBB8' }), bill({ id: 'b3', month: '2026-09', dueDate: '2026-09-05', dueAmount: [3000] })] })] }, REF);
  assert.equal(a.totalBilledAmount, 0); assert.equal(a.notSetBillsCount, 3);
});
test('Q6 payment amount is type-strict: bool/hex never collected', () => {
  assert.equal(A({ customers: [cust({ bills: [bill({ payments: [pay({ amount: true }), pay({ id: 'p2', amount: '0x3E8' })] })] })] }, REF).totalCollectedAmount, 0);
});
test('Q7 archived true-string is archived, false-string stays live', () => {
  const a = A({ customers: [cust({ archived: 'true', archivedAt: '2026-09-01', bills: [bill()] }), cust({ id: 'c2', customerNumber: 2, archived: 'false' })] }, REF);
  assert.equal(a.archivedCustomers, 1);
  assert.ok(a.discrepancies.some((d) => d.ruleId === 'BILL_AFTER_ARCHIVE'));
});
test('Q8 free-connection true-string is exempt from unpriced finding', () => {
  const a = A({ customers: [cust({ isFreeConnection: 'true', bills: [bill({ dueAmount: null })] })] }, REF);
  assert.equal(a.discrepancies.some((d) => d.ruleId === 'UNPRICED_BILL'), false);
});
test('Q9 generated true-string pause leak is flagged', () => {
  const a = A({ customers: [cust({ paused: true, pauseStartDate: '2026-10-20', bills: [bill({ generated: 'true', createdAt: '2026-11-10' })] })] }, REF);
  assert.ok(a.discrepancies.some((d) => d.ruleId === 'BILL_DURING_PAUSE'));
});
test('Q10 impossible bill month stays out of billed total', () => {
  assert.equal(A({ customers: [cust({ bills: [bill({ month: '2026-13', dueDate: '2026-13-05' })] })] }, REF).totalBilledAmount, 0);
});
test('Q11 impossible payment date is not a future-date finding', () => {
  const a = A({ customers: [cust({ bills: [bill({ payments: [pay({ date: '2027-02-30' })] })] })] }, REF);
  assert.equal(a.discrepancies.some((d) => d.ruleId === 'FUTURE_PAYMENT_DATE'), false);
});
test('Q12 clean-bills percent is per bill, not per discrepancy', () => {
  const dirty = bill({ dueAmount: null, dueDate: 'bad', payments: [pay({ amount: -5, method: 'zzz', date: '2027-01-01' })] });
  const clean = bill({ id: 'b2', month: '2026-10', dueDate: '2026-10-05' });
  assert.equal(A({ customers: [cust({ bills: [dirty, clean] })] }, REF).cleanBillsPercent, 50);
});
test('Q13 audit CSV formula-guards names and survives missing fields', () => {
  const s = CSV({ auditedBills: [{ customerNumber: 1, customerName: '=2+2', month: '2026-11' }] });
  assert.ok(s.includes("'=2+2")); assert.ok(s.includes('Not set'));
});
test('Q14 saved audit records: non-array storage is safe both ways', () => {
  const st = { v: '{"x":1}', getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  assert.deepEqual(getSaved(st), []);
  saveRec(st, { auditDate: '2026-11-13', discrepancies: [] });
  assert.equal(JSON.parse(st.v).length, 1);
});
test('Q15 audit SVG never renders NaN from damaged figures', () => {
  assert.equal(SVG({ cleanBillsPercent: NaN, collectionEfficiencyPercent: 'x', totalBills: 'y' }).includes('NaN'), false);
});
test('Q16 audit HTML survives damaged discrepancy rows', () => {
  assert.ok(HTML({ discrepancies: [null, { severity: null, message: 'm' }] }).includes('m'));
});
test('W1 weekly CSV formula-guards note text', () => {
  assert.ok(WCSV([{ id: 'WR-1', week: '2026-11-02', collectionsNote: '=2+2', faultsNote: '', decisions: '', actions: '' }]).includes("'=2+2"));
});
test('W2 placeholder-only weekly note is refused', () => {
  assert.equal(NW({ id: 'WR-1', week: '2026-11-02', collectionsNote: '—', faultsNote: '-', decisions: 'n/a', actions: '' }), null);
});
test('W3 Urdu-digit week date folds to the ISO week', () => {
  assert.equal(NW({ id: 'WR-1', week: '۲۰۲۶-۱۱-۰۲', collectionsNote: 'ok' }).week, '2026-11-02');
});
test('W4 placeholder weekly id is refused', () => {
  assert.equal(NW({ id: '-', week: '2026-11-02', collectionsNote: 'ok' }), null);
});
