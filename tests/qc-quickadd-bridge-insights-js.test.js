import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, saveBillMonth, addPayment } from '../core.js';
import {
  validateQuickAddCustomer,
  formatQuickAddAmount,
  quickAddCustomerSummaryText,
} from '../quick-collect-new-customer-quick-add.js';
import {
  isOpenComplaintStatus,
  isFaultComplaint,
  isFaultTicket,
  buildFaultSuppressedCustomerIds,
  customerHasOpenFault,
  fixCollectDuePkr,
  fixCollectBadgeHtml,
  fixCollectInfo,
} from '../fix-and-collect-bridge.js';
import {
  calculateCollectionInsights,
  renderCollectionInsightsCard,
} from '../dashboard-collection-insights.js';

// Pattern-fake data only.
const base = { name: 'Test User', phone: '03012345678', mohalla: 'Test Mohalla', packageId: '' };
const REF = new Date('2026-11-08T12:00:00Z');

function render(sum) {
  const els = {};
  const card = { querySelector: (q) => (els[q] ??= { textContent: '' }) };
  renderCollectionInsightsCard({ querySelector: () => card }, sum);
  return Object.fromEntries(Object.entries(els).map(([k, v]) => [k, v.textContent]));
}

// 1. Urdu/fullwidth phone digits fold to the Latin stored form.
test('1 quick-add phone Urdu/fullwidth digits stored Latin', () => {
  assert.equal(validateQuickAddCustomer({ ...base, phone: '۰۳۰۱۲۳۴۵۶۷۸' }).values.phone, '03012345678');
  assert.equal(validateQuickAddCustomer({ ...base, phone: '０３０１２３４５６７８' }).values.phone, '03012345678');
});

// 2. A non-string packageId is an error, never a silent no-package.
test('2 quick-add non-string packageId refused', () => {
  for (const bad of [true, 123, {}, []]) {
    assert.ok(validateQuickAddCustomer({ ...base, packageId: bad }).errors.package, String(bad));
  }
});

// 3. Package id resolves case-insensitively to the catalogue plan.
test('3 quick-add package id case canonical', () => {
  const { values, errors } = validateQuickAddCustomer({ ...base, packageId: ' 3MBPS-100GB ' });
  assert.deepEqual(errors, {});
  assert.equal(values.packageId, '3mbps-100gb');
});

// 4. Invisible/placeholder-only mohalla refused; control chars stripped.
test('4 quick-add mohalla invisible/placeholder/control', () => {
  assert.ok(validateQuickAddCustomer({ ...base, mohalla: '​‌﻿' }).errors.mohalla);
  assert.ok(validateQuickAddCustomer({ ...base, mohalla: '—' }).errors.mohalla);
  const ok = validateQuickAddCustomer({ ...base, mohalla: 'Test\nMohalla' });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.values.mohalla, 'Test Mohalla');
});

// 5. Negative zero never renders as PKR -0.
test('5 quick-add amount -0', () => {
  assert.equal(formatQuickAddAmount(-0), 'PKR 0');
});

// 6. Summary never prints undefined or raw control/newline characters.
test('6 quick-add summary undefined/control safe', () => {
  const bare = quickAddCustomerSummaryText({ ok: true, customer: {} });
  assert.ok(!bare.includes('undefined'), bare);
  const line = quickAddCustomerSummaryText({ ok: true, customer: { customerNumber: 7, name: 'A\nB', mohalla: 'MX' } });
  assert.ok(!/[\n]/.test(line), line);
  assert.match(line, /#7 A B \(M X\)/);
});

// 7. Phone separators canonicalise away (spaces/dashes/parens), + kept.
test('7 quick-add phone separators canonical', () => {
  assert.equal(validateQuickAddCustomer({ ...base, phone: '+92 301-1234567' }).values.phone, '+923011234567');
  assert.equal(validateQuickAddCustomer({ ...base, phone: '(0301) 1234567' }).values.phone, '03011234567');
});

// 8. Open-status spellings canonicalise; closed stays closed.
test('8 fix-collect status variants', () => {
  for (const s of ['open', ' Open ', 'IN PROGRESS', 'in-progress', 'In  Progress', 'in_progress']) {
    assert.equal(isOpenComplaintStatus(s), true, s);
  }
  for (const s of ['Resolved', 'closed', '', null, 1]) assert.equal(isOpenComplaintStatus(s), false, String(s));
});

// 9. Category/preset spellings canonicalise; Other/custom stay non-fault.
test('9 fix-collect category/preset variants', () => {
  assert.equal(isFaultComplaint({ status: 'Open', customerId: 'c1', issueCategory: ' fiber cut ' }), true);
  assert.equal(isFaultComplaint({ status: 'Open', customerId: 'c1', issueCategory: 'OTHER' }), false);
  assert.equal(isFaultTicket({ status: 'Open', customerId: 'c1', faultPreset: 'fiber cut / splice loss' }), true);
  assert.equal(isFaultTicket({ status: 'Open', customerId: 'c1', faultPreset: '', customFault: 'x' }), false);
});

// 10. Customer ids canonicalise: 0 valid, whitespace invalid, area outage any spelling.
test('10 fix-collect customer id canonical', () => {
  assert.equal(isFaultComplaint({ status: 'Open', customerId: 0, issueCategory: 'Fiber Cut' }), true);
  assert.equal(isFaultComplaint({ status: 'Open', customerId: ' ', issueCategory: 'Fiber Cut' }), false);
  assert.equal(isFaultComplaint({ status: 'Open', customerId: ' area_outage ', issueCategory: 'Fiber Cut' }), false);
  const complaints = [{ status: 'Open', customerId: ' c1 ', issueCategory: 'Fiber Cut' }];
  assert.deepEqual([...buildFaultSuppressedCustomerIds(complaints, [])], ['c1']);
  assert.equal(customerHasOpenFault(complaints, [], ' c1 '), true);
});

// 11. Null/bool/object customerId never matches a "null"/"true" record; id trims.
test('11 fix-collect due id guard', () => {
  const state = { customers: [
    { id: 'null', bills: [{ month: '2026-12', dueAmount: 1000 }] },
    { id: 'c1', bills: [{ month: '2026-12', dueAmount: 700 }] },
  ] };
  const alloc = { forMonth: () => null };
  assert.equal(fixCollectDuePkr(state, null, alloc), 0);
  assert.equal(fixCollectDuePkr(state, true, alloc), 0);
  assert.equal(fixCollectDuePkr(state, {}, alloc), 0);
  assert.equal(fixCollectDuePkr(state, ' c1 ', alloc), 700);
  assert.equal(fixCollectInfo(state, ' c1 ', alloc).customerId, 'c1');
});

// 12. Only a real boolean true is a FREE connection.
test('12 fix-collect free flag boolean only', () => {
  const alloc = { forMonth: () => null };
  const mk = (flag) => ({ customers: [{ id: 'c1', isFreeConnection: flag, bills: [{ month: '2026-12', dueAmount: 1000 }] }] });
  assert.equal(fixCollectDuePkr(mk('false'), 'c1', alloc), 1000);
  assert.equal(fixCollectDuePkr(mk(true), 'c1', alloc), 0);
});

// 13. Due figures plain-parse: Urdu in, bool/hex refused, bad allocation
// cents fall back to the bill, duplicate months counted once.
test('13 fix-collect due plain figures', () => {
  const state = { customers: [{ id: 'c2', bills: [
    { month: '2026-12', dueAmount: '۱۰۰۰' },
    { month: '2026-11', dueAmount: true },
    { month: '2026-10', dueAmount: '0x10' },
  ] }] };
  assert.equal(fixCollectDuePkr(state, 'c2', { forMonth: () => null }), 1000);
  const state2 = { customers: [{ id: 'c3', bills: [
    { month: '2026-12', dueAmount: 500 },
    { month: '2026-11', dueAmount: 600 },
    { month: '2026-10', dueAmount: 700 },
  ] }] };
  const alloc = { forMonth: (id, m) => ({ balanceDueCents: m === '2026-12' ? NaN : m === '2026-11' ? Infinity : '25000' }) };
  assert.equal(fixCollectDuePkr(state2, 'c3', alloc), 1800);
  const dupe = { customers: [{ id: 'c4', bills: [
    { month: '2026-12', dueAmount: 500 },
    { month: '2026-12', dueAmount: 500 },
  ] }] };
  assert.equal(fixCollectDuePkr(dupe, 'c4', { forMonth: () => ({ balanceDueCents: 50000 }) }), 500);
});

// 14. Badge plain-parses and rounds to whole rupees.
test('14 fix-collect badge plain/whole', () => {
  assert.match(fixCollectBadgeHtml('۱۰۰۰'), /PKR 1,000/);
  assert.equal(fixCollectBadgeHtml(true), '');
  assert.equal(fixCollectBadgeHtml('0x10'), '');
  assert.equal(fixCollectBadgeHtml('1e3'), '');
  assert.equal(fixCollectBadgeHtml(0.4), '');
  assert.match(fixCollectBadgeHtml(999.6), /PKR 1,000/);
});

// 15. Non-Date reference / non-object state never throw.
test('15 insights bad date/state safe', () => {
  assert.equal(calculateCollectionInsights({}, '2026-11-08').today, '');
  assert.equal(calculateCollectionInsights(null, REF).today, '2026-11-08');
  assert.equal(calculateCollectionInsights([], REF).customersVisitedCount, 0);
  assert.equal(calculateCollectionInsights({ customers: 'x' }, REF).successRatePct, null);
});

// 16. Numeric customer ids count as visits; ids trim/dedupe.
test('16 insights numeric visited id', () => {
  let s = createInitialState(['A Test']);
  s.customers[0].id = 42;
  s = saveBillMonth(s, 42, { month: '2026-11', dueAmount: 1000, status: 'pending', dueDate: '2026-11-08' }, REF);
  s = addPayment(s, 42, '2026-11', { amount: 500, date: '2026-11-08', method: 'Cash' }, REF);
  const sum = calculateCollectionInsights(s, REF);
  assert.equal(sum.customersVisitedCount, 1);
  assert.equal(sum.avgPerVisitCents, 50000);
});

// 17. Yesterday receipt amounts stay finite (Infinity never leaks).
test('17 insights yesterday finite amount', () => {
  let s = createInitialState(['A Test']);
  const id = s.customers[0].id;
  s = saveBillMonth(s, id, { month: '2026-11', dueAmount: 1000, status: 'pending', dueDate: '2026-11-08' }, REF);
  s = addPayment(s, id, '2026-11', { amount: 500, date: '2026-11-07', method: 'Cash' }, REF);
  const infState = structuredClone(s);
  infState.customers[0].bills[0].payments[0].amount = Infinity;
  const infSum = calculateCollectionInsights(infState, REF);
  assert.equal(infSum.yesterdayCollectedCents, 0);
  assert.equal(infSum.dayOverDayChangePct, null);
});

// 18. Visited ids trim/dedupe and calculated figures stay finite.
test('18 insights visited trim + finite', () => {
  let s = createInitialState(['A Test', 'B Test']);
  s.customers[0].id = 'c1';
  s.customers[1].id = ' c1 ';
  s = saveBillMonth(s, 'c1', { month: '2026-11', dueAmount: 1000, status: 'pending', dueDate: '2026-11-08' }, REF);
  s = saveBillMonth(s, ' c1 ', { month: '2026-11', dueAmount: 1000, status: 'pending', dueDate: '2026-11-08' }, REF);
  s = addPayment(s, 'c1', '2026-11', { amount: 500, date: '2026-11-08', method: 'Cash' }, REF);
  s = addPayment(s, ' c1 ', '2026-11', { amount: 500, date: '2026-11-08', method: 'Cash' }, REF);
  const sum = calculateCollectionInsights(s, REF);
  assert.equal(sum.customersVisitedCount, 1);
  assert.equal(sum.avgPerVisitCents, 100000);
  for (const k of ['monthBilledCents', 'monthCollectedCents', 'todayCollectedCents', 'yesterdayCollectedCents']) {
    assert.ok(Number.isFinite(sum[k]), k);
  }
});

// 19. Render refuses NaN/Infinity/string figures instead of printing them.
test('19 insights render garbage figures', () => {
  const out = render({
    successRatePct: NaN, monthCollectedCents: NaN, monthBilledCents: Infinity,
    avgPerVisitCents: NaN, customersVisitedCount: -2, hasYesterdayData: true,
    dayOverDayChangePct: Infinity, dayOverDayChangeCents: Infinity,
    todayCollectedCents: 100, yesterdayCollectedCents: 50,
  });
  assert.equal(out['.qc6-rate'], '—');
  assert.equal(out['.qc6-avg'], '—');
  assert.equal(out['.qc6-dod'], '—');
  assert.equal(out['.qc6-dod-badge'], '');
  assert.ok(!JSON.stringify(out).match(/NaN|Infinity/));
  const str = render({ successRatePct: '85', avgPerVisitCents: '50000', customersVisitedCount: '3', hasYesterdayData: false });
  assert.equal(str['.qc6-rate'], '—');
  assert.equal(str['.qc6-avg'], '—');
});

// 20. Yesterday data with no computable change shows no fake 0% badge.
test('20 insights render null change', () => {
  const out = render({
    successRatePct: 50, monthCollectedCents: 10000, monthBilledCents: 20000,
    avgPerVisitCents: 10000, customersVisitedCount: 1, hasYesterdayData: true,
    dayOverDayChangePct: null, dayOverDayChangeCents: null,
    todayCollectedCents: 10000, yesterdayCollectedCents: 0,
  });
  assert.equal(out['.qc6-dod'], '—');
  assert.equal(out['.qc6-dod-badge'], '');
});
