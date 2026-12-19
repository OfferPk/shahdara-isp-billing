// QC shop-asset / shop-maintenance / shop-performance-analytics JS batch pins.
// Pattern-fake data only. 20 fixes: duplicate case-variant ids, placeholder /
// invisible-only words, Urdu-digit dates + year 0000, CSV formula guard,
// numeric id/cost, status/shop-name folding, impossible dates, duplicate
// settlement/allocation counting, future allocation, render figure guards.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../shop-asset.js';
import * as M from '../shop-maintenance.js';
import * as P from '../shop-performance-analytics.js';

const asset = (o = {}) => ({ id: 'SA-1', item: 'Shop desk', purchaseDate: '2025-03-10', cost: 'Rs 12000', location: 'Front room', insurer: 'Insurer A', coverNote: 'Fire cover', status: 'active', disposedDate: '', ...o });
const note = (o = {}) => ({ id: 'SMN-1', date: '2026-11-02', item: 'Ceiling fan', fault: 'Wobbles', action: 'Tightened', cost: 'Rs 450', doneBy: 'Saad', ...o });
const REF = new Date('2026-10-16T07:00:00Z');
const cust = (pays) => ({ customers: [{ id: 'c1', customerNumber: 11, name: 'Test Customer 11', bills: [{ month: '2026-10', payments: pays }] }] });
const pay = (id, o = {}) => ({ id, date: '2026-10-06', amount: 1000, method: 'Cash at Alpha shop', ...o });
const stl = (id, shop, date, amount, allocs) => ({ id, shop, amount, date, note: '', createdAt: '', allocations: allocs });
const alloc = (pid, date, amount) => ({ customerId: 'c1', customerNumber: 11, customerName: 'Test Customer 11', billMonth: date.slice(0, 7), paymentId: pid, date, amount });
const row = (card, shop) => card.shops.find((r) => r.shop === shop);

test('1 asset duplicate id case-variant counted once', () => {
  assert.equal(A.normalizeShopAssetList([asset(), asset({ id: 'sa-1', item: 'Other' })]).length, 1);
  assert.equal(A.recordShopAsset([asset()], asset({ id: 'SA-1 ' })).length, 1);
  assert.equal(A.findShopAsset([asset()], 'sa-1').item, 'Shop desk');
});
test('2 asset placeholder/invisible/CR-LF-tab text guard', () => {
  assert.equal(A.normalizeShopAsset(asset({ id: '-' })), null);
  assert.equal(A.normalizeShopAsset(asset({ item: 'n/a' })), null);
  assert.equal(A.normalizeShopAsset(asset({ item: '​﻿' })), null);
  assert.equal(A.normalizeShopAsset(asset({ item: 'Shop\r\ndesk\tchair' })).item, 'Shop desk chair');
  assert.equal(A.normalizeShopAsset(asset({ coverNote: '​' })).coverNote, '');
});
test('3 asset status case/space fold', () => {
  assert.equal(A.normalizeShopAsset(asset({ status: ' Disposed ', disposedDate: '2026-01-05' })).status, 'disposed');
  assert.equal(A.normalizeShopAsset(asset({ status: 'DISPOSED', disposedDate: '2026-01-05' })).disposedDate, '2026-01-05');
});
test('4 asset Urdu-digit date fold, year 0000 refused', () => {
  assert.equal(A.normalizeShopAsset(asset({ purchaseDate: '۲۰۲۵-۰۳-۱۰' })).purchaseDate, '2025-03-10');
  assert.equal(A.isStrictDate('0000-01-01'), false);
});
test('5 asset disposed before purchase refused', () => {
  assert.equal(A.normalizeShopAsset(asset({ status: 'disposed', disposedDate: '2025-03-09' })), null);
  assert.equal(A.markShopAssetDisposed([asset()], 'SA-1', '2025-03-09')[0].status, 'active');
});
test('6 asset by-location case-variant group is complete', () => {
  const g = A.shopAssetsByLocation([asset({ location: 'Front Room' }), asset({ id: 'SA-2', location: 'front room' })]);
  assert.equal(g.length, 1);
  assert.equal(g[0].assets.length, 2);
});
test('7 asset CSV formula guard, plain negative kept', () => {
  assert.ok(A.shopAssetCsv([asset({ item: '=SUM(A1:A2)' })]).includes('"\'=SUM'));
  assert.ok(A.shopAssetCsv([asset({ item: '-5' })]).includes('"-5"'));
});
test('8 asset numeric id/cost kept, bool refused', () => {
  assert.equal(A.normalizeShopAsset(asset({ id: 123, cost: 12000 })).id, '123');
  assert.equal(A.normalizeShopAsset(asset({ cost: 12000 })).cost, '12000');
  assert.equal(A.normalizeShopAsset(asset({ id: true })), null);
});
test('9 maintenance duplicate id case-variant counted once', () => {
  assert.equal(M.normalizeShopMaintenanceNoteList([note(), note({ id: 'smn-1', fault: 'Other' })]).length, 1);
});
test('10 maintenance placeholder/invisible refused', () => {
  assert.equal(M.normalizeShopMaintenanceNote(note({ id: '-' })), null);
  assert.equal(M.normalizeShopMaintenanceNote(note({ doneBy: '​' })), null);
  assert.equal(M.normalizeShopMaintenanceNote(note({ fault: 'unknown' })), null);
});
test('11 maintenance Urdu-digit date, year 0000, spaces', () => {
  assert.equal(M.normalizeShopMaintenanceNote(note({ date: '۲۰۲۶-۱۱-۰۲' })).date, '2026-11-02');
  assert.equal(M.validShopMaintenanceDay('0000-01-01'), false);
  assert.equal(M.validShopMaintenanceDay(' 2026-11-02 '), true);
});
test('12 maintenance CSV formula guard + CR fold', () => {
  assert.ok(M.shopMaintenanceNoteCsv([note({ fault: '=cmd' })]).includes('"\'=cmd"'));
  assert.ok(!M.shopMaintenanceNoteCsv([note({ action: 'Fixed\r\nnow' })]).includes('\r'));
});
test('13 maintenance numeric id/cost kept', () => {
  assert.equal(M.normalizeShopMaintenanceNote(note({ id: 7, cost: 450 })).id, '7');
  assert.equal(M.normalizeShopMaintenanceNote(note({ cost: 450 })).cost, '450');
});
test('14 maintenance double-space item grouping', () => {
  assert.equal(M.shopMaintenanceItems([note({ item: 'Ceiling  fan' }), note({ id: 'SMN-2', item: 'Ceiling fan' })]).length, 1);
  assert.equal(M.shopMaintenanceNotesForItem([note({ item: 'Ceiling  fan' })], 'ceiling fan').length, 1);
});
test('15 scorecard impossible month falls back', () => {
  assert.equal(P.buildShopScorecard(cust([pay('p1')]), [], '2026-13', REF).month, '2026-10');
  assert.equal(P.buildShopScorecard(cust([pay('p1')]), [], '2026-00', REF).month, '2026-10');
});
test('16 scorecard impossible payment/settlement dates never counted', () => {
  const c = P.buildShopScorecard(
    cust([pay('p1', { date: '2026-10-32', amount: 5000 }), pay('p2')]),
    [stl('s1', 'Alpha Shop', '2026-10-32', 1000, [alloc('p2', '2026-02-30', 1000)])],
    '2026-10', REF);
  const r = row(c, 'Alpha Shop');
  assert.equal(r.collected, 1000);
  assert.equal(r.settlementsInMonth, 0);
  assert.equal(r.oldestUnsettledDate, '2026-10-06');
});
test('17 scorecard duplicate settlement/allocation counted once', () => {
  const s = stl('s1', 'Alpha Shop', '2026-10-09', 1000, [alloc('p1', '2026-10-06', 1000)]);
  const c = P.buildShopScorecard(cust([pay('p1')]), [s, { ...s, id: 'S1' }], '2026-10', REF);
  assert.equal(row(c, 'Alpha Shop').settlementsInMonth, 1);
  assert.equal(row(c, 'Alpha Shop').lagSamples, 1);
  const a = alloc('p1', '2026-10-02', 1000);
  const c2 = P.buildShopScorecard(cust([pay('p1')]), [stl('s2', 'Alpha Shop', '2026-10-09', 2000, [a, { ...a }])], '2026-10', REF);
  assert.equal(row(c2, 'Alpha Shop').lagSamples, 1);
});
test('18 scorecard future allocation is no fabricated zero lag', () => {
  const c = P.buildShopScorecard(cust([pay('p1')]), [stl('s1', 'Alpha Shop', '2026-10-09', 1000, [alloc('p1', '2026-10-12', 1000)])], '2026-10', REF);
  assert.equal(row(c, 'Alpha Shop').lagSamples, 0);
  assert.equal(row(c, 'Alpha Shop').avgSettlementLagDays, null);
});
test('19 scorecard shop-name variant is one row', () => {
  const c = P.buildShopScorecard(cust([pay('p1')]), [stl('s1', ' alpha  shop ', '2026-10-09', 1000, [alloc('p1', '2026-10-06', 1000)])], '2026-10', REF);
  assert.equal(c.shops.length, 1);
  assert.equal(row(c, 'Alpha Shop').avgSettlementLagDays, 3);
});
test('20 scorecard render figure guards', () => {
  const h = P.renderShopScorecardHtml({ shops: [{ shop: 'Alpha Shop', collected: NaN, sharePct: true, unsettled: '1e3', oldestUnsettledDays: -3, avgSettlementLagDays: Infinity, unsettledWarning: 'false' }] }, 'en');
  assert.ok(!h.includes('true%'));
  assert.ok(!h.includes('-3'));
  assert.ok(!h.includes('Infinity'));
  assert.ok(!h.includes('⚠️'));
});
