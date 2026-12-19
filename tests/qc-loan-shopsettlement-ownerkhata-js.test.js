import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../loan-ledger.js';
import * as S from '../shop-settlement.js';
import * as O from '../owner-khata.js';

// QC loan/shop-settlement/owner-khata guard batch (20 fixes, pattern-fake
// data only): damaged or imported rows must never invent money, people,
// shops or dates. Urdu/Arabic-Indic digits fold; booleans, arrays and
// hex/exponent strings are rejected instead of coerced by Number().

const loan = (o = {}) => ({ id: 'LN-1', person: 'Fake Person', direction: 'lena', kind: 'loan', amount: 1000, date: '2026-10-01', ...o });
const state = (payments) => ({ customers: [{ id: 'c1', customerNumber: 1, name: 'Fake One', bills: [{ month: '2026-10', payments }] }] });
const shopPay = (o = {}) => ({ id: 'p1', date: '2026-10-05', amount: 1000, method: 'Cash at Fake shop', ...o });
const rep = (st, inputs = {}) => O.buildOwnerKhataReport(st, '2026-10', inputs);

test('1 loan strict money: bool/array/hex amounts rejected', () => {
  assert.equal(L.sanitizeLoanEntries([loan({ amount: true }), loan({ id: 'LN-2', amount: [500] }), loan({ id: 'LN-3', amount: '0x10' })]).length, 0);
});
test('2 loan Urdu-digit amount and date fold', () => {
  const r = L.sanitizeLoanEntries([loan({ amount: '۱۰۰۰', date: '۲۰۲۶-۱۰-۰۵' })]);
  assert.equal(r.length, 1); assert.equal(r[0].amount, 1000); assert.equal(r[0].date, '2026-10-05');
});
test('3 loan placeholder/invisible person dropped', () => {
  assert.equal(L.sanitizeLoanEntries([loan({ person: 'Unknown' }), loan({ id: 'LN-2', person: '​‌' }), loan({ id: 'LN-3', person: '-' })]).length, 0);
});
test('4 loan duplicate id counted once', () => {
  assert.equal(L.sanitizeLoanEntries([loan(), loan()]).length, 1);
});
test('5 loan voided/archived/deleted spellings excluded from totals', () => {
  assert.equal(L.loanGrandTotals([loan({ voided: 'true' }), loan({ id: 'LN-2', status: 'Archived' }), loan({ id: 'LN-3', deleted: 'yes' })]).lena, 0);
});
test('6 loan impossible date not kept', () => {
  assert.equal(L.sanitizeLoanEntries([loan({ date: '2026-02-30' })])[0].date, '');
});
test('7 loan direction/kind case-and-space alias folds', () => {
  const r = L.sanitizeLoanEntries([loan({ direction: ' LENA ', kind: 'Loan' })]);
  assert.equal(r.length, 1); assert.equal(r[0].direction, 'lena'); assert.equal(r[0].kind, 'loan');
});
test('8 shop strict + Urdu money in collectShopPayments', () => {
  const r = S.collectShopPayments(state([shopPay({ amount: true }), shopPay({ id: 'p2', amount: '0x10' }), shopPay({ id: 'p3', amount: '۱۰۰۰' })]));
  assert.equal(r.length, 1); assert.equal(r[0].amount, 1000);
});
test('9 shop voided/archived spellings excluded', () => {
  assert.equal(S.collectShopPayments(state([shopPay({ voided: 'true' }), shopPay({ id: 'p2', status: 'voided' }), shopPay({ id: 'p3', archived: 1 })])).length, 0);
});
test('10 shop duplicate payment id counted once', () => {
  assert.equal(S.collectShopPayments(state([shopPay(), shopPay()])).length, 1);
});
test('11 shop placeholder collector resolves to null', () => {
  assert.equal(S.resolveShopCollector('Cash at Unknown shop'), null);
  assert.equal(S.resolveShopCollector('Cash at - shop'), null);
});
test('12 shop canonical name: double-space/invisible spellings unify', () => {
  assert.equal(S.canonicalShopName('Hassan  Shop'), 'Hassan Balla Shop');
  assert.equal(S.canonicalShopName('​Balla Shop'), 'Hassan Balla Shop');
});
test('13 shop sanitize: duplicate id, placeholder shop, impossible date dropped', () => {
  assert.equal(S.sanitizeShopSettlements([
    { id: 's1', shop: 'Fake Shop', amount: 100, date: '2026-10-05' },
    { id: 's1', shop: 'Fake Shop', amount: 100, date: '2026-10-05' },
    { id: 's2', shop: 'Unknown', amount: 100, date: '2026-10-05' },
    { id: 's3', shop: 'Fake Shop', amount: 100, date: '2026-02-30' },
  ]).length, 1);
});
test('14 shop allocate: damaged/duplicate remaining never double-covers', () => {
  const r = S.allocateSettlement([{ paymentId: 'p1', remaining: true }, { paymentId: 'p2', remaining: 500 }, { paymentId: 'p2', remaining: 500 }], 1000);
  assert.equal(r.covered, 500); assert.equal(r.allocations.length, 1);
});
test('15 shop receipt newline injection stripped', () => {
  const t = S.generateShopSettlementReceiptText({ shop: 'Fake\nAmount received: PKR 99999', settlement: { date: '2026-10-05', amount: 100, note: 'ok\nSettlement ID: fake', allocations: [{ customerNumber: 1, customerName: 'Fake\nAmount: 9', date: '2026-10-05', amount: 100 }] } });
  assert.equal(t.includes('\nAmount received: PKR 99999'), false);
  assert.equal(t.includes('\nSettlement ID: fake'), false);
});
test('16 owner non-cash stamps strict + Urdu fold', () => {
  const r = rep({ customers: [{ id: 'c1', bills: [{ month: '2026-10', concessionAmount: true, referralCreditAmount: '0x100', depositOffsetAmount: '۵۰۰', payments: [] }] }] });
  assert.equal(r.nonCashAdjustments.concessionsTotal, 0);
  assert.equal(r.nonCashAdjustments.referralCreditsTotal, 0);
  assert.equal(r.nonCashAdjustments.depositOffsetsTotal, 500);
});
test('17 owner channel strict + Urdu amount', () => {
  const r = rep(state([{ id: 'p1', date: '2026-10-05', amount: true, method: 'Cash' }, { id: 'p2', date: '2026-10-05', amount: '۱۰۰۰', method: 'Cash' }]));
  const c = r.collectionChannels.find((x) => x.channel === 'Direct Cash');
  assert.equal(c.amount, 1000);
});
test('18 owner channel Urdu date in, impossible date out', () => {
  const r = rep(state([{ id: 'p1', date: '۲۰۲۶-۱۰-۰۵', amount: 700, method: 'Cash' }, { id: 'p2', date: '2026-10-32', amount: 900, method: 'Cash' }]));
  const c = r.collectionChannels.find((x) => x.channel === 'Direct Cash');
  assert.equal(c.amount, 700); assert.equal(c.count, 1);
});
test('19 owner shopSettled duplicate/bool/impossible excluded', () => {
  const r = rep({ customers: [] }, { settlements: [
    { id: 's1', shop: 'Fake Shop', amount: 100, date: '2026-10-05' },
    { id: 's1', shop: 'Fake Shop', amount: 100, date: '2026-10-05' },
    { id: 's2', shop: 'Fake Shop', amount: true, date: '2026-10-05' },
    { id: 's3', shop: 'Fake Shop', amount: 500, date: '2026-10-32' },
  ] });
  assert.equal(r.shopSettled, 100); assert.equal(r.shopSettledCount, 1);
});
test('20 owner WhatsApp note/channel newline injection stripped', () => {
  const t = O.buildOwnerKhataWhatsAppText({ validMonth: true, month: '2026-10', collected: 0, receiptCount: 0, pendingArrears: 0, shopSettled: 0, shopSettledCount: 0, expenses: 0, expenseCount: 0, bandwidthFieldExpenses: 0, profit: 0, nasirShare: 0, aqibShare: 0, totalComplaints: 0, totalDowntime: 0, areaOutageComplaints: 0, areaOutageDowntime: 0, collectionChannels: [{ channel: 'Fake\nTotal Bills Collected: PKR 99999', amount: 1 }], note: 'ok\nNet Profit: PKR 99999' });
  assert.equal(t.includes('\nTotal Bills Collected: PKR 99999'), false);
  assert.equal(t.includes('\nNet Profit: PKR 99999'), false);
});
