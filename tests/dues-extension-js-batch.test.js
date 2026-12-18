/**
 * dues-extension-js-batch.test.js — Dues List bill-extension,
 * bill-delivery, and bill-exceptions JS batch (20 fixes).
 * Pattern-fake data only. Pins from plan38 / plan205 / plan107
 * stay: second grant needs a note, one delivery record per bill,
 * four exception reasons only, clearance needs note + real date.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBillExtension, normalizeBillExtensions, extensionsForBill,
  activeBillExtension, grantBillExtension, ladderPositionForBill,
  isLadderPausedForBill, applyExtensionsToBills, billExtensionSummaryText,
  billExtensionFilename, billExtensionHtml, billExtensionCsv,
} from '../bill-extension.js';
import {
  normalizeBillDelivery, normalizeBillDeliveryList, findBillDelivery,
  recordBillDelivery, removeBillDelivery, billDeliveriesForCustomer,
  billDeliveriesForBill, undeliveredBills, undeliveredBillsBeforeDue,
  dueDateForDelivery, billDeliveryHtml, billDeliveryCsv,
  billDeliverySummaryText,
} from '../bill-delivery.js';
import {
  billExceptionAmountCents, normalizeExceptionBill, buildBillExceptions,
  normalizeExceptionClearance, normalizeExceptionClearanceList,
  applyBillExceptionClearance, openBillExceptions, billExceptionSummaryText,
  billExceptionHtml, billExceptionCsv,
} from '../bill-exceptions.js';

const ext = (overrides = {}) => ({
  customerId: 'C-1', billMonth: '2026-10', originalDueDate: '2026-10-05',
  extendedDueDate: '2026-10-20', reason: 'Salary delayed', grantedBy: 'Owner',
  ...overrides,
});
const del = (overrides = {}) => ({
  id: 'BD-1', billId: 'C-1 · 2026-11', customerId: 'C-1', method: 'in-person',
  deliveredBy: 'Saad', date: '2026-11-03', ...overrides,
});
const bill = (overrides = {}) => ({
  id: 'BILL-1', customerId: 'C-76', customerName: 'Orient school',
  month: '2026-11', amountCents: 200000, ...overrides,
});

// 1. Extension text guards: numeric id kept, bool/object/array refused, bidi/newline forge stripped.
test('1 extension numeric id kept; bool/object refused; bidi and newline stripped', () => {
  assert.equal(normalizeBillExtension(ext({ customerId: 101 })).customerId, '101');
  assert.equal(normalizeBillExtension(ext({ customerId: true })), null);
  assert.equal(normalizeBillExtension(ext({ customerId: {} })), null);
  assert.equal(normalizeBillExtension(ext({ billMonth: null, billId: ['B-1'] })), null);
  const cleaned = normalizeBillExtension(ext({ reason: 'ok\u202Eevil\nnext line', grantedBy: 'Ow\u200Bner' }));
  assert.equal(cleaned.reason, 'okevil next line');
  assert.equal(cleaned.grantedBy, 'Owner');
});

// 2. Extension Urdu-digit dates/month/today/filename fold to ASCII; impossible Urdu refused; grantedAt real or null.
test('2 extension Urdu-digit dates and month read as ASCII; grantedAt garbage stays null', () => {
  const cleaned = normalizeBillExtension(ext({
    billMonth: '۲۰۲۶-۱۰', originalDueDate: '۲۰۲۶-۱۰-۰۵',
    extendedDueDate: '۲۰۲۶-۱۰-۲۰', grantedAt: '۲۰۲۶-۱۰-۰۶',
  }));
  assert.equal(cleaned.billMonth, '2026-10');
  assert.equal(cleaned.originalDueDate, '2026-10-05');
  assert.equal(cleaned.extendedDueDate, '2026-10-20');
  assert.equal(cleaned.grantedAt, '2026-10-06');
  assert.equal(normalizeBillExtension(ext({ extendedDueDate: '۲۰۲۶-۰۲-۳۰' })), null);
  assert.equal(normalizeBillExtension(ext({ grantedAt: 'whenever' })).grantedAt, null);
  assert.equal(isLadderPausedForBill(
    { customerId: 'C-1', billMonth: '2026-10', dueDate: '2026-10-05' }, [ext()], '۲۰۲۶-۱۰-۱۰'), true);
  assert.equal(billExtensionFilename('۲۰۲۶-۱۰-۱۰'), 'bill-extensions-2026-10-10.csv');
});

// 3. Extension month must be real; billId fallback; customer case fold closes second-grant bypass; billId match both ways.
test('3 extension unreal month falls back to bill id; case variant is same bill; bill id match wins', () => {
  assert.equal(normalizeBillExtension(ext({ billMonth: '2026-13' })), null);
  assert.equal(normalizeBillExtension(ext({ billMonth: 'garbage', billId: 'B-9' })).billMonth, null);
  assert.equal(normalizeBillExtension(ext({ billMonth: 'garbage', billId: 'B-9' })).billId, 'B-9');
  const first = grantBillExtension([], ext());
  const bypass = grantBillExtension(first.extensions, ext({ customerId: 'c-1', extendedDueDate: '2026-10-28' }));
  assert.equal(bypass.granted, false);
  assert.equal(bypass.refusal, 'second-extension-needs-note');
  const byId = [ext({ billMonth: null, billId: 'B-9' })];
  assert.equal(activeBillExtension(byId, { customerId: 'C-1', billMonth: '2026-10', billId: 'b-9' }).extendedDueDate, '2026-10-20');
  assert.equal(extensionsForBill([ext({ billId: 'B-9' })], { customerId: 'C-1', billId: 'B-9' }).length, 1);
});

// 4. Exact duplicate extension counted once; exact grant replay idempotent.
test('4 exact duplicate extension stored once and replay does not double-count', () => {
  assert.equal(normalizeBillExtensions([ext(), ext()]).length, 1);
  assert.match(billExtensionSummaryText([ext(), ext()], '2026-10-10'), /^1 extension on 1 bill/);
  const first = grantBillExtension([], ext());
  const replay = grantBillExtension(first.extensions, ext());
  assert.equal(replay.granted, true);
  assert.equal(replay.extensions.length, 1);
});

// 5. Archived/cancelled extension never pauses or counts; archived bill never returns to ladder.
test('5 archived extension retired; archived bill stays off the ladder', () => {
  assert.equal(normalizeBillExtension(ext({ archived: true })), null);
  assert.equal(normalizeBillExtension(ext({ status: 'Cancelled' })), null);
  assert.equal(normalizeBillExtensions([ext({ archived: 'true' })]).length, 0);
  const archivedBill = { customerId: 'C-1', billMonth: '2026-10', dueDate: '2026-10-05', archived: true };
  assert.equal(ladderPositionForBill(archivedBill, [ext()], '2026-10-21').paused, true);
  const applied = applyExtensionsToBills([archivedBill], [ext()], '2026-10-21');
  assert.deepEqual(applied.counts, { total: 0, paused: 0, extended: 0, unaffected: 0 });
  assert.equal(applied.bills.length, 0);
});

// 6. applyExtensionsToBills skips corrupt rows and counts a duplicate bill once.
test('6 apply skips corrupt rows; duplicate bill row counted once', () => {
  const row = { customerId: 'C-1', billMonth: '2026-10', dueDate: '2026-10-05' };
  const applied = applyExtensionsToBills(
    [row, { ...row, customerId: 'c-1' }, null, 'junk', 42], [ext()], '2026-10-10');
  assert.deepEqual(applied.counts, { total: 1, paused: 1, extended: 0, unaffected: 0 });
  assert.equal(applied.paused.length, 1);
  assert.equal(applied.bills.length, 0);
});

// 7. Extension CSV formula defused; HTML name prototype-safe; invalid today never says passed.
test('7 extension CSV formula defused; toString customer shows id; invalid today status honest', () => {
  const csv = billExtensionCsv([ext({ reason: '=cmd|calc' })], { names: { 'C-1': '=SUM(A1)' } });
  assert.match(csv, /'=SUM\(A1\)/);
  assert.match(csv, /'=cmd\|calc/);
  const html = billExtensionHtml([ext({ customerId: 'toString' })], { names: {}, today: '2026-10-10' });
  assert.match(html, /<strong>toString<\/strong>/);
  assert.doesNotMatch(html, /function/);
  assert.doesNotMatch(billExtensionHtml([ext()], { today: 'bad' }), /passed/);
  assert.match(billExtensionHtml([ext()], { today: 'bad' }), /Extension recorded/);
});

// 8. Delivery text guards: numeric ids kept, bool/object refused, bidi/newline stripped.
test('8 delivery numeric ids kept; bool/object refused; bidi stripped', () => {
  const cleaned = normalizeBillDelivery(del({ id: 7, customerId: 101, deliveredBy: 'Saad\u202E\nFake' }));
  assert.equal(cleaned.id, '7');
  assert.equal(cleaned.customerId, '101');
  assert.equal(cleaned.deliveredBy, 'Saad Fake');
  assert.equal(normalizeBillDelivery(del({ id: true })), null);
  assert.equal(normalizeBillDelivery(del({ customerId: {} })), null);
});

// 9. Delivery Urdu date/due month/reference fold; method spelling variant canonical, unknown refused.
test('9 delivery Urdu-digit date and due month read; method variant canonical', () => {
  assert.equal(normalizeBillDelivery(del({ date: '۲۰۲۶-۱۱-۰۳' })).date, '2026-11-03');
  assert.equal(normalizeBillDelivery(del({ date: '۲۰۲۶-۰۲-۳۰' })), null);
  assert.equal(dueDateForDelivery('۲۰۲۶-۱۱'), '2026-11-01');
  assert.equal(normalizeBillDelivery(del({ method: ' Message ' })).method, 'message');
  assert.equal(normalizeBillDelivery(del({ method: 'IN_PERSON' })).method, 'in-person');
  assert.equal(normalizeBillDelivery(del({ method: 'email' })), null);
  assert.deepEqual(
    undeliveredBillsBeforeDue([], [{ billId: 'C-3', dueDate: '2026-11-05' }], '۲۰۲۶-۱۱-۰۳')
      .map((b) => b.billId), ['C-3']);
});

// 10. Delivery duplicate id case variant once; remove/find numeric and case-insensitive.
test('10 delivery duplicate id case variant once; remove and find fold case', () => {
  assert.equal(normalizeBillDeliveryList([
    del(), del({ id: 'bd-1', billId: 'C-2 · 2026-11', customerId: 'C-2' }),
  ]).length, 1);
  assert.equal(recordBillDelivery([del()], del({ id: 'BD-1', billId: 'C-2', customerId: 'C-2' })).length, 1);
  assert.equal(removeBillDelivery([del()], 'bd-1').length, 0);
  assert.equal(findBillDelivery([del({ billId: '99' })], 99).id, 'BD-1');
});

// 11. Delivery filters: bool/object query matches nothing, numeric query searches, empty lists all.
test('11 delivery bool/object filter returns nothing; numeric filter searches', () => {
  const list = [del(), del({ id: 'BD-2', billId: 'C-2 · 2026-11', customerId: '101' })];
  assert.deepEqual(billDeliveriesForCustomer(list, true), []);
  assert.deepEqual(billDeliveriesForBill(list, {}), []);
  assert.deepEqual(billDeliveriesForCustomer(list, 101).map((r) => r.id), ['BD-2']);
  assert.equal(billDeliveriesForCustomer(list, '').length, 2);
});

// 12. Undelivered: duplicate bill once, numeric bill kept, archived bill not chased, archived record proves nothing.
test('12 undelivered duplicate once; numeric kept; archived bill and record excluded', () => {
  const bills = [
    { billId: 'C-3 · 2026-11', dueDate: '2026-11-05' },
    { billId: 'c-3 · 2026-11', dueDate: '2026-11-05' },
    { billId: 99, dueDate: '2026-11-05' },
    { billId: 'C-4 · 2026-11', dueDate: '2026-11-05', archived: true },
  ];
  assert.deepEqual(undeliveredBills([], bills).map((b) => b.billId), ['99', 'C-3 · 2026-11']);
  assert.equal(normalizeBillDeliveryList([del({ archived: true })]).length, 0);
  assert.equal(billDeliverySummaryText([del({ status: 'archived' })]), 'No bill deliveries recorded.');
  assert.deepEqual(
    undeliveredBills([del({ archived: true })], [{ billId: 'C-1 · 2026-11', dueDate: '2026-11-05' }])
      .map((b) => b.billId), ['C-1 · 2026-11']);
});

// 13. Delivery CSV formula defused inside quotes; HTML single quote escaped.
test('13 delivery CSV formula defused; HTML single quote escaped', () => {
  const csv = billDeliveryCsv([del({ deliveredBy: '=cmd' })]);
  assert.match(csv, /"'=cmd"/);
  const html = billDeliveryHtml([del({ deliveredBy: "O'Brien <x>" })]);
  assert.match(html, /O&#39;Brien &lt;x&gt;/);
});

// 14. Exceptions text guards: bool/object/array ids refused, numeric kept, bidi stripped.
test('14 exception bool/object/array id refused; numeric kept; bidi stripped', () => {
  assert.equal(normalizeExceptionBill(bill({ id: true })), null);
  assert.equal(normalizeExceptionBill(bill({ customerId: {} })), null);
  assert.equal(normalizeExceptionBill(bill({ id: ['a', 'b'] })), null);
  const cleaned = normalizeExceptionBill(bill({ id: 42, customerId: 101, customerName: 'Ori\u202Eent\nSchool' }));
  assert.equal(cleaned.id, '42');
  assert.equal(cleaned.customerId, '101');
  assert.equal(cleaned.customerName, 'Orient School');
});

// 15. Exception amount plain-decimal: Urdu/grouped/cents-string read; hex/exp/bool/array/absurd refused.
test('15 exception amount Urdu and grouped read; hex exponent bool absurd refused', () => {
  assert.equal(billExceptionAmountCents({ amount: '۱۵۰۰' }), 150000);
  assert.equal(billExceptionAmountCents({ amount: '1,500.50' }), 150050);
  assert.equal(billExceptionAmountCents({ amountCents: '۲۰۰۰۰۰' }), 200000);
  assert.equal(billExceptionAmountCents({ amount: '0x10' }), null);
  assert.equal(billExceptionAmountCents({ amount: '1e3' }), null);
  assert.equal(billExceptionAmountCents({ amount: true }), null);
  assert.equal(billExceptionAmountCents({ amount: [1500] }), null);
  assert.equal(billExceptionAmountCents({ amount: '999999999999999999' }), null);
  assert.equal(billExceptionAmountCents({ amountCents: '2000.50' }), null);
});

// 16. Exceptions Urdu month folds; duplicate customer case variant flagged; suspended numeric/case match, bool ignored.
test('16 exception Urdu month reads; duplicate case variant flagged; suspended id folds', () => {
  assert.equal(normalizeExceptionBill(bill({ month: '۲۰۲۶-۱۱' })).month, '2026-11');
  const dup = buildBillExceptions({ bills: [bill(), bill({ id: 'BILL-2', customerId: 'c-76' })] });
  assert.deepEqual(dup.map((e) => e.reason), ['duplicate_bill']);
  assert.equal(buildBillExceptions({
    bills: [bill({ customerId: '101' })], suspendedCustomerIds: [101],
  }).length, 1);
  assert.equal(buildBillExceptions({
    bills: [bill()], suspendedCustomerIds: ['c-76'],
  }).length, 1);
  assert.equal(buildBillExceptions({
    bills: [bill({ customerId: 'true' })], suspendedCustomerIds: [true],
  }).length, 0);
});

// 17. Exception ids unique when two bills share one bill id; clearance targets one row.
test('17 exception ids unique for shared bill id; one clearance clears one row', () => {
  const exceptions = buildBillExceptions({ bills: [bill({ amountCents: 0 }), bill({ amountCents: 0 })] });
  const ids = exceptions.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  const zero = exceptions.filter((e) => e.reason === 'zero_amount');
  assert.equal(zero.length, 2);
  const cleared = applyBillExceptionClearance(exceptions, [], {
    exceptionId: zero[1].id, customerId: 'C-76', billId: 'BILL-1',
    reason: 'zero_amount', method: 'fixed', note: 'Amount corrected', date: '2026-11-02',
  });
  assert.equal(openBillExceptions(exceptions, cleared).filter((e) => e.reason === 'zero_amount').length, 1);
});

// 18. Clearance spelling variant and Urdu date read; duplicate clearance once; mismatched clearance refused.
test('18 clearance variant and Urdu date read; duplicate once; mismatch refused', () => {
  const clean = normalizeExceptionClearance({
    exceptionId: 'e1', customerId: 'C-76', billId: 'BILL-1',
    reason: ' Zero Amount ', method: ' Fixed ', note: 'ok', date: '۲۰۲۶-۱۱-۰۲',
  });
  assert.equal(clean.reason, 'zero_amount');
  assert.equal(clean.method, 'fixed');
  assert.equal(clean.date, '2026-11-02');
  assert.equal(normalizeExceptionClearanceList([clean, { ...clean, method: 'accepted' }]).length, 1);
  const exceptions = buildBillExceptions({ bills: [bill({ amountCents: 0 })] });
  assert.equal(applyBillExceptionClearance(exceptions, [], {
    exceptionId: exceptions[0].id, customerId: 'C-99', billId: 'BILL-1',
    reason: 'zero_amount', method: 'fixed', note: 'Wrong customer', date: '2026-11-02',
  }), null);
  assert.equal(applyBillExceptionClearance(exceptions, [], {
    exceptionId: exceptions[0].id, customerId: 'C-76', billId: 'BILL-1',
    reason: 'duplicate_bill', method: 'fixed', note: 'Wrong reason', date: '2026-11-02',
  }), null);
});

// 19. Exceptions CSV formula defused; HTML single-quote and prototype method safe; summary ignores corrupt rows.
test('19 exception CSV formula defused; HTML prototype safe; summary ignores corrupt', () => {
  const exception = {
    id: 'x', customerId: 'C-1', customerName: '=cmd', billId: 'B1', month: '2026-11',
    reason: 'zero_amount', reasonLabel: 'Zero-amount bill', detail: 'a\rb',
  };
  assert.match(billExceptionCsv([exception]), /'=cmd/);
  const html = billExceptionHtml(
    { ...exception, customerName: "O'Brien" },
    { method: 'toString', date: undefined, note: 'n', exceptionId: 'x', customerId: 'C-1', billId: 'B1', reason: 'zero_amount' },
  );
  assert.match(html, /O&#39;Brien/);
  assert.doesNotMatch(html, /function|undefined/);
  assert.equal(billExceptionSummaryText([{ id: 'x', reason: 'weird' }, null, 'junk']), 'No bill exceptions.');
  assert.equal(openBillExceptions([{ id: 'x', reason: 'zero_amount' }, { id: 'x', reason: 'zero_amount' }], []).length, 1);
});

// 20. Archived bill out of report; priced/expected figures plain-decimal guarded.
test('20 archived bill excluded; priced hex refused and Urdu expected reads', () => {
  assert.deepEqual(buildBillExceptions({ bills: [bill({ archived: true, amountCents: 0 })] }), []);
  assert.equal(normalizeExceptionBill(bill({ status: 'cancelled' })), null);
  const cleaned = normalizeExceptionBill(bill({ pricedCents: '0x10', expectedCents: 220000 }));
  assert.equal(cleaned.pricedCents, null);
  assert.equal(cleaned.expectedCents, 220000);
  const outdated = buildBillExceptions({
    bills: [bill({ pricedCents: 200000, expectedAmount: '۲۲۰۰' })],
  });
  assert.deepEqual(outdated.map((e) => e.reason), ['outdated_price']);
});
