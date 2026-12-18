import test from 'node:test';
import assert from 'node:assert/strict';
import { manualServiceStatusLabel, profileArchiveLabel } from '../profile-labels.js';
import { buildProfilePrintCardHtml, validProfilePrintCardDay } from '../profile-print-card.js';
import {
  fullMonthsSinceConnection,
  profileGrossProfit,
  profileInvestmentBreakdown,
  profileInvestmentRecovery,
  profileMonthlyProfit,
} from '../profile-profit.js';

// Customers list profile-view JS batch: labels, print card and profit
// figures for the customer opened from the list. Pattern-fake data only.
const card = (o = {}) => buildProfilePrintCardHtml(
  { customerName: 'Fake One', printDate: '2026-11-06', ...o },
  (v) => `PKR ${v}`,
);

test('labels: whitespace archived-since falls back to plain Archived', () => {
  assert.equal(profileArchiveLabel(true, '   '), 'Profile: Archived');
  assert.equal(profileArchiveLabel(true, ' 2026-01-01 '), 'Profile: Archived since 2026-01-01');
});

test('labels: non-string archived-since never prints [object Object]', () => {
  assert.equal(profileArchiveLabel(true, {}), 'Profile: Archived');
  assert.equal(profileArchiveLabel(true, ['x']), 'Profile: Archived');
});

test('labels: service status case/space/underscore variants canonical', () => {
  assert.equal(manualServiceStatusLabel(' Active '), 'Service status: Active');
  assert.equal(manualServiceStatusLabel('OFFLINE'), 'Service status: Offline');
  assert.equal(manualServiceStatusLabel('not_set'), 'Service status: Not chosen');
  assert.equal(manualServiceStatusLabel('__proto__'), 'Service status: Not set');
});

test('labels: string "false" archived flag does not archive', () => {
  assert.equal(profileArchiveLabel('false'), 'Profile: Active');
  assert.equal(profileArchiveLabel(0), 'Profile: Active');
});

test('card: date trailing junk / bad time / year 0000 refused, datetime ok', () => {
  assert.equal(validProfilePrintCardDay('2026-11-06GARBAGE'), null);
  assert.equal(validProfilePrintCardDay('2026-11-06T99:99'), null);
  assert.equal(validProfilePrintCardDay('0000-11-06'), null);
  assert.equal(validProfilePrintCardDay('2026-11-06T10:15:00'), '2026-11-06');
});

test('card: Urdu-digit print date folds', () => {
  assert.equal(validProfilePrintCardDay('۲۰۲۶-۱۱-۰۶'), '2026-11-06');
  assert.ok(card({ printDate: '۲۰۲۶-۱۱-۰۶' }).includes('Printed on 2026-11-06'));
});

test('card: Urdu/grouped money in, hex/exp/array money out', () => {
  assert.ok(card({ outstanding: '۳٬۰۰۰' }).includes('PKR 3000'));
  assert.ok(card({ outstanding: '3,000.50' }).includes('PKR 3000.5'));
  assert.ok(card({ outstanding: '0x10' }).includes('Not recorded'));
  assert.ok(card({ outstanding: '1e3' }).includes('Not recorded'));
  assert.ok(card({ outstanding: [3000] }).includes('Not recorded'));
});

test('card: sub-cent and unsafe money refused, not rounded/guessed', () => {
  assert.ok(card({ outstanding: '10.005' }).includes('Not recorded'));
  assert.ok(card({ outstanding: 1e20 }).includes('Not recorded'));
});

test('card: numeric customer/contact number prints, not Not set', () => {
  const h = card({ customerNumber: 36, contactNumber: 3012345678 });
  assert.ok(h.includes('#36'));
  assert.ok(h.includes('3012345678'));
});

test('card: placeholder/invisible/forge text cleaned', () => {
  const h = card({ customerName: 'Fake\u202EOne\nTwo', knownAs: 'N/A', mohalla: ' - ', handlingNote: 'null' });
  assert.ok(h.includes('Fake One Two'));
  assert.ok(!h.includes('\u202E'));
  assert.ok(h.includes('No handling note recorded'));
  assert.equal((h.match(/Not set/g) || []).length, 4);
});

test('card: null input and throwing formatter never crash', () => {
  assert.equal(buildProfilePrintCardHtml(null), null);
  const h = buildProfilePrintCardHtml(
    { customerName: 'Fake One', printDate: '2026-11-06', outstanding: 500 },
    () => { throw new Error('boom'); },
  );
  assert.ok(h.includes('PKR 500'));
});

test('card: last payment Urdu amount/date in, array refused', () => {
  assert.ok(card({ lastPayment: { amount: '۲٬۰۰۰', date: '۲۰۲۶-۱۰-۱۹' } }).includes('PKR 2000 · 2026-10-19'));
  assert.ok(card({ lastPayment: [] }).includes('No payment yet'));
});

test('profit: whitespace selling/cost is missing, never invented zero', () => {
  assert.equal(profileGrossProfit({ monthlySellingAmount: '  ', monthlyPurchaseCost: 1000 }), null);
  assert.equal(profileGrossProfit({ monthlySellingAmount: 3000, monthlyPurchaseCost: ' ' }), null);
});

test('profit: Urdu/grouped gross in, hex/array/bool out', () => {
  assert.equal(profileGrossProfit({ monthlySellingAmount: '۳٬۰۰۰', monthlyPurchaseCost: '1,000' }), 2000);
  assert.equal(profileGrossProfit({ monthlySellingAmount: '0x10', monthlyPurchaseCost: 1 }), null);
  assert.equal(profileGrossProfit({ monthlySellingAmount: [3000], monthlyPurchaseCost: 1000 }), null);
  assert.equal(profileGrossProfit({ monthlySellingAmount: true, monthlyPurchaseCost: 1000 }), null);
});

test('profit: negative selling/cost is missing, not inflated gross', () => {
  assert.equal(profileGrossProfit({ monthlySellingAmount: 3000, monthlyPurchaseCost: -1000 }), null);
  assert.equal(profileGrossProfit({ monthlySellingAmount: -3000, monthlyPurchaseCost: 1000 }), null);
});

test('profit: monthly Urdu month + bill month whitespace match, tax follows parsed selling', () => {
  const cust = {
    id: 'CUST-FAKE-1',
    monthlySellingAmount: '۳٬۰۰۰',
    monthlyPurchaseCost: 1000,
    bills: [{ month: ' 2026-11 ', concessionAmount: '۵۰۰' }],
  };
  const state = { customers: [{ id: 'CUST-FAKE-1', bills: [{ month: '2026-11', amount: 3000, payments: [] }] }] };
  const r = profileMonthlyProfit(cust, state, '۲۰۲۶-۱۱');
  assert.equal(r.hasBill, true);
  assert.equal(r.concession, 500);
  assert.equal(r.tax, 585);
  assert.equal(r.discounts, 0);
  assert.equal(r.net, 1500);
});

test('profit: bool concession is 0, never PKR 1', () => {
  const cust = {
    id: 'CUST-FAKE-1',
    monthlySellingAmount: 3000,
    monthlyPurchaseCost: 1000,
    bills: [{ month: '2026-11', concessionAmount: true }],
  };
  const state = { customers: [{ id: 'CUST-FAKE-1', bills: [{ month: '2026-11', amount: 3000, payments: [] }] }] };
  const r = profileMonthlyProfit(cust, state, '2026-11');
  assert.equal(r.concession, 0);
  assert.equal(r.net, 2000);
});

test('profit: fullMonths strict calendar + Urdu fold + datetime', () => {
  assert.equal(fullMonthsSinceConnection('2026-02-30', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('0000-01-01', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('۲۰۲۶-۰۱-۱۵', '2026-11-06'), 9);
  assert.equal(fullMonthsSinceConnection('2026-01-15T10:00:00', '2026-11-06'), 9);
});

test('profit: whitespace/invalid connection date flags missing', () => {
  const base = { monthlySellingAmount: 3000, monthlyPurchaseCost: 1000, routerPrice: 5000 };
  const a = profileInvestmentRecovery({ ...base, connectionDate: '   ' }, { today: '2026-11-06' });
  assert.equal(a.connectionDateMissing, true);
  const b = profileInvestmentRecovery({ ...base, connectionDate: '2026-02-30' }, { today: '2026-11-06' });
  assert.equal(b.connectionDateMissing, true);
  assert.equal(b.kind, 'forward');
});

test('profit: zero-meter-only investment is known zero; null customer safe', () => {
  const bd = profileInvestmentBreakdown({ fiberMeters: 0 });
  assert.equal(bd.total, 0);
  const rec = profileInvestmentRecovery(
    { fiberMeters: 0, monthlySellingAmount: 3000, monthlyPurchaseCost: 1000 },
    { today: '2026-11-06' },
  );
  assert.equal(rec.kind, 'nothing-to-recover');
  assert.equal(profileGrossProfit(null), null);
  assert.equal(profileMonthlyProfit(null, null, '2026-11').hasBill, false);
  assert.equal(profileInvestmentBreakdown(null).total, null);
});
