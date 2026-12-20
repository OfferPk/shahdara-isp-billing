import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBalanceReply, validBalanceReplyDate, normalizeBalanceReplyVariant, logBalanceReplySent, findBalanceReplySends, balanceReplySentText, balanceReplySummaryText } from '../balance-reply.js';
import { calculateCreditBalances, creditBalancesCountText, renderDashboardCreditBalances } from '../dashboard-credit-balances.js';
import { normalizeWadaDashboardList, wadaDashboardTotals, wadaDashboardPointsForCounts, wadaDashboardSearchRows, wadaDashboardCustomers, wadaDashboardCsv } from '../wada-dashboard.js';

const entry = (id, cust, amt) => ({ id, customerId: cust, source: 'overpayment', sourcePaymentId: 'P-' + id, amountCents: amt, date: '2026-12-01' });
const rec = (id, cust, status = 'kept', d = '2026-12-01') => ({ id, customer: cust, promisedDate: d, status });

test('1 balance money grouping/fullwidth/arabic separator, absurd refused', () => {
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: '1,500' }).outstandingCents, 150000);
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: '１,５００' }).outstandingCents, 150000);
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: '1,50,000' }).outstandingCents, 15000000);
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: '1500٫50' }).outstandingCents, 150050);
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: 1e20 }), null);
});
test('2 balance date digit fold, invalid time refused', () => {
  assert.equal(validBalanceReplyDate('۲۰۲۶-۱۲-۰۱'), '2026-12-01');
  assert.equal(validBalanceReplyDate('２０２６-１２-０１'), '2026-12-01');
  assert.equal(validBalanceReplyDate('2026-12-01T99:99'), null);
  assert.equal(validBalanceReplyDate('0000-01-01'), null);
});
test('3 balance placeholder name/id blank, tatweel variant too', () => {
  const r = buildBalanceReply({ customerId: 'tbd', customerName: 'unkn\u0640own', outstanding: 100 });
  assert.equal(r.customerId, ''); assert.equal(r.customerName, '');
  assert.ok(!r.text.includes('unknown'));
});
test('4 balance bidi mark stripped from name', () => {
  assert.ok(!buildBalanceReply({ customerId: 'C1', customerName: 'Ali\u202eevil', outstanding: 100 }).text.includes('\u202e'));
});
test('5 balance variant fullwidth and Urdu word', () => {
  assert.equal(normalizeBalanceReplyVariant('ｕｒｄｕ'), 'urdu');
  assert.equal(normalizeBalanceReplyVariant('اردو'), 'urdu');
});
test('6 dispute dedupe case-variant once, placeholder ids distinct', () => {
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: 1000, openDisputes: [{ id: 'D-1', disputedAmount: 100 }, { id: 'd-1', disputedAmount: 100 }] }).disputedCents, 10000);
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: 1000, openDisputes: [{ id: 'unknown', disputedAmount: 100 }, { id: 'unknown', disputedAmount: 200 }] }).disputedCents, 30000);
});
test('7 balance getter safety dispute/lastPayment/labels', () => {
  const bad = {}; Object.defineProperty(bad, 'disputedAmount', { get() { throw new Error('x'); } });
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: 1000, openDisputes: [bad, { id: 'D2', disputedAmount: 100 }] }).disputedCents, 10000);
  const lp = {}; Object.defineProperty(lp, 'amount', { get() { throw new Error('x'); } });
  assert.equal(buildBalanceReply({ customerId: 'C1', outstanding: 100, lastPayment: lp }).lastPayment, null);
  const lab = {}; Object.defineProperty(lab, 'noAmountDue', { get() { throw new Error('x'); } });
  assert.equal(balanceReplySummaryText({ balanceKind: 'none' }, lab), 'No amount due.');
});
test('8 send log identity placeholder/channel/id canonical', () => {
  assert.equal(logBalanceReplySent([], { customerId: 'unknown', sentAt: '2026-12-01' }).length, 0);
  let l = logBalanceReplySent([], { customerId: 'C1', sentAt: '2026-12-01', channel: 'WhatsApp' });
  l = logBalanceReplySent(l, { customerId: 'c1', sentAt: '2026-12-01', channel: 'whatsapp' });
  assert.equal(l.length, 1);
  assert.equal(findBalanceReplySends(l, 'Ｃ１').length, 1);
});
test('9 sent text earliest date first', () => {
  assert.ok(balanceReplySentText([{ sentAt: '2026-12-05' }, { sentAt: '2026-12-01' }]).includes('2026-12-01'));
});
test('10 credit canonical customer id parity', () => {
  assert.equal(calculateCreditBalances({ customers: [{ id: 'C-1' }] }, [entry('E1', 'C-001', 50000)], []).amountCents, 50000);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'C1' }] }, [entry('E1', 'C 1', 50000)], []).amountCents, 50000);
});
test('11 credit getter safety state/customer/summary/render', () => {
  const c = { id: 'C1' }; Object.defineProperty(c, 'archived', { get() { throw new Error('x'); } });
  assert.equal(calculateCreditBalances({ customers: [c] }, [entry('E1', 'C1', 50000)], []).amountCents, 50000);
  const s = {}; Object.defineProperty(s, 'customers', { get() { throw new Error('x'); } });
  assert.equal(calculateCreditBalances(s, [], []).count, 0);
  const sum = {}; Object.defineProperty(sum, 'count', { get() { throw new Error('x'); } });
  assert.ok(creditBalancesCountText(sum).startsWith('0'));
  renderDashboardCreditBalances({ getElementById() { throw new Error('x'); } }, { amountCents: 100, count: 1 });
});
test('12 credit gone flag shapes fullwidth/status/01', () => {
  assert.equal(calculateCreditBalances({ customers: [{ id: 'C1', archived: 'ｙｅｓ' }] }, [entry('E1', 'C1', 50000)], []).count, 0);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'C1', status: 'archived' }] }, [entry('E1', 'C1', 50000)], []).count, 0);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'C1', deleted: '01' }] }, [entry('E1', 'C1', 50000)], []).count, 0);
});
test('13 credit lakh figure reads', () => {
  assert.ok(creditBalancesCountText({ count: '1,50,000' }).startsWith('150000'));
});
test('14 wada date year 0000 refused, fullwidth folds', () => {
  assert.equal(normalizeWadaDashboardList([rec('1', 'C1', 'kept', '0000-01-01')]).length, 0);
  assert.equal(normalizeWadaDashboardList([rec('1', 'C1', 'kept', '２０２６-１２-０１')]).length, 1);
});
test('15 wada placeholder/boolean/object identity refused', () => {
  assert.equal(normalizeWadaDashboardList([rec('1', 'unknown')]).length, 0);
  assert.equal(normalizeWadaDashboardList([rec('1', 'unkn\u0640own')]).length, 0);
  assert.equal(normalizeWadaDashboardList([rec('1', true)]).length, 0);
  assert.equal(normalizeWadaDashboardList([rec({}, 'C1')]).length, 0);
});
test('16 wada duplicate id case/leading-zero once', () => {
  assert.equal(normalizeWadaDashboardList([rec('W-1', 'C1'), rec('w-001', 'C1')]).length, 1);
});
test('17 wada status aliases kept-on-time/late/open', () => {
  assert.equal(normalizeWadaDashboardList([rec('1', 'C1', 'kept on time')])[0].status, 'kept');
  assert.equal(normalizeWadaDashboardList([rec('1', 'C1', 'late')])[0].status, 'keptLate');
  assert.equal(normalizeWadaDashboardList([rec('1', 'C1', 'open')])[0].status, 'pending');
});
test('18 wada bidi stripped, fullwidth customer/search identity', () => {
  assert.ok(!normalizeWadaDashboardList([rec('1', 'Ali\u202e')])[0].customer.includes('\u202e'));
  assert.equal(wadaDashboardTotals([rec('1', 'Ｃ１'), rec('2', 'C1')]).customers, 1);
  assert.equal(wadaDashboardSearchRows([{ name: 'Customer One', customer: 'C1' }], 'ＣＵＳＴＯＭＥＲ').length, 1);
});
test('19 wada count comma/fullwidth figures', () => {
  assert.equal(wadaDashboardPointsForCounts({ kept: '1,000', keptLate: 0, broken: 0 }), 5000);
  assert.equal(wadaDashboardPointsForCounts({ kept: '２０', keptLate: 0, broken: 0 }), 100);
});
test('20 wada getter/display placeholder/csv bidi safety', () => {
  const bad = { id: '9', customer: 'C9', promisedDate: '2026-12-01' };
  Object.defineProperty(bad, 'status', { get() { throw new Error('x'); } });
  assert.equal(normalizeWadaDashboardList([bad, rec('1', 'C1')]).length, 1);
  const row = { customer: 'C2' }; Object.defineProperty(row, 'name', { get() { throw new Error('x'); } });
  assert.equal(wadaDashboardSearchRows([row, { name: 'Ali', customer: 'C1' }], 'ali').length, 1);
  assert.equal(wadaDashboardCustomers([rec('1', 'C1')], [{ id: 'C1', name: 'unknown' }])[0].name, 'C1');
  assert.ok(wadaDashboardCsv([{ customer: 'C1', name: '\u202e=2+2', kept: 1 }]).split('\n')[1].includes("'"));
});
