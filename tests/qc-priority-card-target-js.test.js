// QC priority / customer-card / daily-target JS batch pins.
// Pattern-fake data only. Each test names the counted fix it pins.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as qc2 from '../qc2-priority.js';
import * as qc3 from '../qc3-customer-card.js';
import * as dtp from '../daily-target-progress.js';

const CAT = [{ label: '10Mbps Unlimited', id: '10mbps', price: 2500 }];

test('fix 1: high-balance folds Urdu/Arabic/full-width/comma dues', () => {
  assert.equal(qc2.qc2HasHighBalance('۲٬۵۰۰'), true);
  assert.equal(qc2.qc2HasHighBalance('2,500'), true);
  assert.equal(qc2.qc2HasHighBalance('２５００'), true);
  assert.equal(qc2.qc2HasHighBalance('١٥٠٠'), false);
});

test('fix 2: high-balance refuses array/valueOf/hex/exponent coercion', () => {
  assert.equal(qc2.qc2HasHighBalance([2500]), false);
  assert.equal(qc2.qc2HasHighBalance({ valueOf: () => 2500 }), false);
  assert.equal(qc2.qc2HasHighBalance('0x9c4'), false);
  assert.equal(qc2.qc2HasHighBalance('2e3'), false);
});

test('fix 3: sort order folds case/space/bidi spelling of oldest', () => {
  assert.equal(qc2.qc2SortOrderFromValue(' Oldest '), 'oldest');
  assert.equal(qc2.qc2SortOrderFromValue('OLDEST'), 'oldest');
  assert.equal(qc2.qc2SortOrderFromValue('⁦oldest⁩'), 'oldest');
  assert.equal(qc2.qc2SortOrderFromValue('bogus'), 'amount');
});

test('fix 4: priority tier folds case/space/bidi group spelling', () => {
  assert.equal(qc2.qc2PriorityTier(' high  priority '), 'high');
  assert.equal(qc2.qc2PriorityTier('MEDIUM PRIORITY'), 'medium');
  assert.equal(qc2.qc2PriorityTier('⁦Low Priority⁩'), 'low');
  assert.equal(qc2.qc2PriorityTier('bogus'), null);
});

test('fix 5: top reason skips placeholder/blank/non-string reasons', () => {
  assert.equal(qc2.qc2TopReason({ reasons: ['—', '  ', 42, 'Real reason'] }), 'Real reason');
  assert.equal(qc2.qc2TopReason({ reasons: ['N/A'] }), null);
});

test('fix 6: priority map skips placeholder ids and trims id keys', () => {
  const m = qc2.qc2PriorityByCustomerId({ groups: [{ customers: [
    { customerId: '—', group: 'x' },
    { customerId: ' c-1 ', group: 'High Priority' },
    { customerId: '', group: 'y' },
  ] }] });
  assert.equal(m.size, 1);
  assert.equal(m.get('c-1').group, 'High Priority');
});

test('fix 7: high-balance tiers fold string counts, refuse Infinity', () => {
  assert.deepEqual(qc2.qc2HighBalanceTiers({ openBillCount: '۲', longestOverdueDays: '90' }), ['multi-month', 'long-overdue']);
  assert.deepEqual(qc2.qc2HighBalanceTiers({ openBillCount: Infinity, longestOverdueDays: Infinity }), []);
});

test('fix 8: oldest-first folds Urdu month, placeholder/invalid month last', () => {
  const sorted = qc2.qc2SortByOldestFirst([
    { name: 'placeholder', earliestUnpaidMonth: '—', totalDues: 9000, customerNumber: 1 },
    { name: 'urdu', earliestUnpaidMonth: '۲۰۲۵-۱۲', totalDues: 100, customerNumber: 2 },
    { name: 'plain', earliestUnpaidMonth: '2026-01', totalDues: 100, customerNumber: 3 },
    { name: 'invalid', earliestUnpaidMonth: '2026-13', totalDues: 8000, customerNumber: 4 },
  ]);
  assert.deepEqual(sorted.map((e) => e.name), ['urdu', 'plain', 'placeholder', 'invalid']);
});

test('fix 9: oldest-first tie-break folds dues/number, NaN dues read as 0', () => {
  const sorted = qc2.qc2SortByOldestFirst([
    { name: 'nan', earliestUnpaidMonth: '2026-01', totalDues: NaN, customerNumber: 1 },
    { name: 'urdu-dues', earliestUnpaidMonth: '2026-01', totalDues: '۵٬۰۰۰', customerNumber: 9 },
    { name: 'plain', earliestUnpaidMonth: '2026-01', totalDues: 3000, customerNumber: '۲' },
    { name: 'plain2', earliestUnpaidMonth: '2026-01', totalDues: 3000, customerNumber: 10 },
  ]);
  assert.deepEqual(sorted.map((e) => e.name), ['urdu-dues', 'plain', 'plain2', 'nan']);
});

test('fix 10: package name placeholder is empty, spacing/bidi cleaned', () => {
  assert.equal(qc3.qc3CardActions({ packageSpeed: '—' }, CAT).packageName, '');
  assert.equal(qc3.qc3CardActions({ packageSpeed: 'N/A' }, CAT).packageName, '');
  assert.equal(qc3.qc3CardActions({ packageSpeed: ' 10Mbps   Unlimited ' }, CAT).packageName, '10Mbps Unlimited');
});

test('fix 11: Urdu/comma monthly selling amount folds to its figure', () => {
  assert.equal(qc3.qc3MonthlyPackage({ monthlySellingAmount: '۳٬۰۰۰', packageSpeed: '' }, CAT), 3000);
  assert.equal(qc3.qc3MonthlyPackage({ monthlySellingAmount: '3,000', packageSpeed: '' }, CAT), 3000);
});

test('fix 12: Urdu-digit phone folds to a dialable tel link', () => {
  assert.equal(qc3.qc3CardActions({ phone: '۰۳۰۰۱۲۳۴۵۶۷' }).callHref, 'tel:03001234567');
});

test('fix 13: a short undiallable phone gives no tel link', () => {
  assert.equal(qc3.qc3CardActions({ phone: '123' }).callHref, null);
  assert.equal(qc3.qc3CardActions({ phone: '03001234567' }).callHref, 'tel:03001234567');
});

test('fix 14: 0,0 GPS placeholder gives no maps link', () => {
  assert.equal(qc3.qc3CardActions({ gpsLat: 0, gpsLng: 0 }).mapsUrl, null);
});

test('fix 15: target amount format folds Urdu/comma figures', () => {
  assert.equal(dtp.formatDailyTargetProgressAmount('۳٬۰۰۰'), 'PKR 3,000');
  assert.equal(dtp.formatDailyTargetProgressAmount('3,000'), 'PKR 3,000');
});

test('fix 16: target amount format refuses array/valueOf/hex coercion', () => {
  assert.equal(dtp.formatDailyTargetProgressAmount([3000]), 'Not set');
  assert.equal(dtp.formatDailyTargetProgressAmount({ valueOf: () => 3000 }), 'Not set');
  assert.equal(dtp.formatDailyTargetProgressAmount('0xbb8'), 'Not set');
});

test('fix 17: target normalise folds Urdu, sub-rupee/coercion unset', () => {
  assert.equal(dtp.normalizeDailyTargetProgressTarget('۵۰٬۰۰۰'), 50000);
  assert.equal(dtp.normalizeDailyTargetProgressTarget(0.4), null);
  assert.equal(dtp.normalizeDailyTargetProgressTarget([50000]), null);
});

test('fix 18: progress collected folds Urdu, negative/coercion read as 0', () => {
  const a = dtp.dailyTargetProgress('۱۲٬۰۰۰', 50000);
  assert.equal(a.collected, 12000);
  assert.equal(a.progressPct, 24);
  const b = dtp.dailyTargetProgress(-5000, 50000);
  assert.equal(b.collected, 0);
  assert.equal(b.progressPct, 0);
  assert.equal(b.remaining, 50000);
  assert.equal(dtp.dailyTargetProgress([12000], 50000).collected, 0);
});

test('fix 19: damaged progress pct clamps 0-100 and folds Urdu pct', () => {
  assert.equal(dtp.dailyTargetProgressText({ collected: 100, targetSet: true, progressPct: 250 }), 'Today: PKR 100 · 100%');
  assert.equal(dtp.dailyTargetProgressText({ collected: 100, targetSet: true, progressPct: -20 }), 'Today: PKR 100 · 0%');
  assert.equal(dtp.dailyTargetProgressText({ collected: 100, targetSet: true, progressPct: '۲۴' }), 'Today: PKR 100 · 24%');
  assert.ok(dtp.dailyTargetProgressHtml({ collected: 100, target: 500, remaining: 400, targetSet: true, progressPct: 250 }).includes('width: 100%'));
});

test('fix 20: damaged negative figures clamp, targetSet must be boolean true', () => {
  assert.equal(dtp.dailyTargetProgressText({ collected: -500, targetSet: 'false', progressPct: 50 }), 'Today: PKR 0');
  const html = dtp.dailyTargetProgressHtml({ collected: -500, target: -1000, remaining: -400, targetSet: true, progressPct: 50 });
  assert.ok(!html.includes('PKR -'), html);
});
