// Customers card-style/star/tag-sheet JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer records.
import test from 'node:test';
import assert from 'node:assert/strict';
import { customerIdPillClass, healthScoreBandClass } from '../customer-card-style.js';
import { evaluateStarTimelyPayer, starBillSettlement } from '../star-subscribers.js';
import { tagRowHtml, tagReviewItemHtml, taggedRowHtml } from '../new-customer-tag-sheet.js';

const REF = '2026-10-15';
const payment = (id, date, amount = 3000) => ({ id, date, amount, method: 'Cash' });
const bill = (month, payments, extra = {}) => ({ id: `bill-${month}`, month, dueAmount: 3000, status: 'pending', payments, ...extra });
const timely = (extra = {}) => ({
  id: 'cust-test', customerNumber: 1201, name: 'Synthetic Customer', monthlySellingAmount: 3000,
  archived: false, isFreeConnection: false,
  bills: [
    bill('2026-07', [payment('p1', '2026-07-10')]),
    bill('2026-08', [payment('p2', '2026-08-09')]),
    bill('2026-09', [payment('p3', '2026-09-10')])
  ], ...extra
});
const alloc = (map) => ({ forMonth: (id, m) => map[m] ?? null, byPaymentId: new Map() });

test('1 pill: Urdu/fullwidth/grouped customer number folds in', () => {
  assert.equal(customerIdPillClass('۲'), 'customer-id-pill-1');
  assert.equal(customerIdPillClass('２'), 'customer-id-pill-1');
  assert.equal(customerIdPillClass('1,002'), customerIdPillClass(1002));
});
test('2 pill: bool/array/hex/exponent/fractional/unsafe refuse', () => {
  for (const v of [true, [2], '0x2', '1e2', 2.9, 1e21, ' ', null]) assert.equal(customerIdPillClass(v), '');
});
test('3 health: Urdu/fullwidth score folds in', () => {
  assert.equal(healthScoreBandClass('۸۵'), 'health-score-high');
  assert.equal(healthScoreBandClass('４５'), 'health-score-mid');
});
test('4 health: whitespace/bool/array/hex/exponent is no-score, never low', () => {
  for (const v of [' ', true, [85], '0x55', '1e2', '', null]) assert.equal(healthScoreBandClass(v), '');
});
test('5 health: out-of-range score gets no band', () => {
  assert.equal(healthScoreBandClass(150), '');
  assert.equal(healthScoreBandClass(-5), '');
  assert.equal(healthScoreBandClass(0), 'health-score-low');
  assert.equal(healthScoreBandClass(100), 'health-score-high');
});
test('6 star: Urdu-digit reference date and bill month fold in', () => {
  const c = timely();
  c.bills[0] = bill('۲۰۲۶-۰۷', [payment('p1', '2026-07-10')]);
  const r = evaluateStarTimelyPayer({ customers: [c] }, c, '۲۰۲۶-۱۰-۱۵');
  assert.equal(r.today, REF);
  assert.equal(r.starred, true);
});
test('7 star: year-0000 month/date never settles timely', () => {
  const s = starBillSettlement(timely(), { month: '0000-01', payments: [], dueAmount: 1 },
    alloc({ '0000-01': { billAmountCents: 100, balanceDueCents: 0, creditSources: [{ amountCents: 100, paymentDate: '0000-01-05' }] } }));
  assert.equal(s.month, null);
  assert.equal(s.timely, false);
});
test('8 star: Urdu settlement date folds, junk suffix refuses', () => {
  const ok = starBillSettlement(timely(), { month: '2026-07', payments: [], dueAmount: 1000 },
    alloc({ '2026-07': { billAmountCents: 100, balanceDueCents: 0, creditSources: [{ amountCents: 100, paymentDate: '۲۰۲۶-۰۷-۰۵' }] } }));
  assert.equal(ok.completionDate, '2026-07-05');
  const bad = starBillSettlement(timely(), { month: '2026-07', payments: [], dueAmount: 1000 },
    alloc({ '2026-07': { billAmountCents: 100, balanceDueCents: 0, creditSources: [{ amountCents: 100, paymentDate: '2026-07-05junk' }] } }));
  assert.equal(bad.completionDate, null);
});
test('9 star: waiver stamp bool/hex/sub-paisa settles nothing, Urdu/grouped settles', () => {
  const mk = (amt) => starBillSettlement(timely(),
    { month: '2026-07', payments: [], dueAmount: 1000, concessionAmount: amt, concessionAppliedAt: '2026-07-05' },
    alloc({ '2026-07': { billAmountCents: 100000, balanceDueCents: 0, creditSources: [] } }));
  assert.equal(mk(true).completionDate, null);
  assert.equal(mk('0x3e8').completionDate, null);
  assert.equal(mk(1000.001).completionDate, null);
  assert.equal(mk('۱,۰۰۰').completionDate, '2026-07-05');
});
test('10 star: numeric id and id variant resolve the customer', () => {
  const c = timely({ id: 102 });
  assert.equal(evaluateStarTimelyPayer({ customers: [c] }, 102, REF).starred, true);
  const d = timely({ id: 'Cust-Test' });
  assert.equal(evaluateStarTimelyPayer({ customers: [d] }, 'cust​-test', REF).starred, true);
});
test('11 star: deleted/merged/archived/free flag variants block', () => {
  for (const extra of [{ deleted: true }, { status: 'merged' }, { archived: 'true' }]) {
    assert.equal(evaluateStarTimelyPayer({ customers: [timely(extra)] }, 'cust-test', REF).reason, 'archived');
  }
  assert.equal(evaluateStarTimelyPayer({ customers: [timely({ isFreeConnection: 'true' })] }, 'cust-test', REF).reason, 'free-connection');
});
test('12 star: deleted duplicate bill never shadows the live bill', () => {
  const c = timely();
  c.bills.unshift(bill('2026-07', [], { deleted: true }));
  assert.equal(evaluateStarTimelyPayer({ customers: [c] }, c, REF).starred, true);
});
test('13 star: duplicate credit source / payment counted once', () => {
  const s = starBillSettlement(timely(), { month: '2026-07', payments: [], dueAmount: 1000 },
    alloc({ '2026-07': { billAmountCents: 100, balanceDueCents: 0, creditSources: [
      { paymentId: 'x1', amountCents: 60, paymentDate: '2026-07-05' },
      { paymentId: 'X1', amountCents: 60, paymentDate: '2026-07-05' }] } }));
  assert.equal(s.completionDate, null);
});
test('14 star: allocation cents bool/hex/fractional refuse', () => {
  for (const amt of [true, '0x64', 99.5]) {
    const s = starBillSettlement(timely(), { month: '2026-07', payments: [], dueAmount: 1000 },
      alloc({ '2026-07': { billAmountCents: 100, balanceDueCents: 0, creditSources: [{ amountCents: amt, paymentDate: '2026-07-05' }] } }));
    assert.equal(s.completionDate, null);
  }
});
test('15 tag: waived Infinity/negative/bool/hex displays PKR 0, Urdu/grouped folds', () => {
  for (const amt of [Infinity, -500, true, '0x10']) {
    assert.match(tagRowHtml({ customerId: 'x', name: 'Test', canTag: true, waivedAmount: amt }), /PKR 0 → PKR 0/);
  }
  assert.match(tagRowHtml({ customerId: 'x', name: 'Test', canTag: true, waivedAmount: '۱,۱۹۵' }), /PKR 1,195/);
});
test('16 tag: null/malformed rows never crash, no undefined text', () => {
  for (const html of [tagRowHtml(null), tagReviewItemHtml(null), taggedRowHtml(null), tagRowHtml('x')]) {
    assert.doesNotMatch(html, /undefined|NaN/);
  }
});
test('17 tag: name/area/phone forge collapses, placeholders drop', () => {
  const html = tagRowHtml({ customerId: 'x', customerNumber: '۲', name: 'Test\nName​‮', area: 'Unknown', phone: '0300\n999', canTag: true, waivedAmount: 100 });
  assert.match(html, /#2/);
  assert.match(html, /Test Name/);
  assert.doesNotMatch(html, /Unknown|‮/);
});
test('18 tag: id/month attribute forge stripped, year-0000 month drops', () => {
  const html = taggedRowHtml({ customerId: 'a\nb', name: 'Test', customerNumber: 2, month: '0000-01', waivedAmount: 100 });
  assert.match(html, /data-nct-tagged-row="ab"/);
  assert.match(html, /data-nct-untag-month=""/);
  assert.doesNotMatch(html, /0000-01/);
});
test('19 tag: invisible/placeholder name falls back, missing number has no bare #', () => {
  const html = tagReviewItemHtml({ customerId: 'x', name: '​', waivedAmount: 100 });
  assert.match(html, /Customer/);
  assert.doesNotMatch(html, /#\s*·|#</);
});
test('20 tag: cannot-tag reason forge collapses, placeholder reason drops', () => {
  const html = tagRowHtml({ customerId: 'x', name: 'Test', canTag: false, cannotTagReason: 'Already\ntagged‮' });
  assert.match(html, /Already tagged/);
  const blank = tagRowHtml({ customerId: 'x', name: 'Test', canTag: false, cannotTagReason: 'Unknown' });
  assert.doesNotMatch(blank, /nct-row-note/);
});
