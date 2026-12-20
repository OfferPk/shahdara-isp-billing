// Customers profile labels/print-card/profit re-audit JS batch: 20 guards.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { manualServiceStatusBareLabel, profileArchiveLabel } from '../profile-labels.js';
import { buildProfilePrintCardHtml, validProfilePrintCardDay } from '../profile-print-card.js';
import { fullMonthsSinceConnection, profileGrossProfit, profileMonthlyProfit } from '../profile-profit.js';

const dir = dirname(fileURLToPath(import.meta.url));
const fmt = (value) => `PKR ${value}`;
const base = {
  customerName: 'Dummy One', customerNumber: '36', knownAs: 'Dummy',
  mohalla: 'Dummy Mohalla', packageLabel: '15 Mbps', packagePrice: 3000,
  outstanding: 3000, lastPayment: { amount: 3000, date: '2026-10-05' },
  contactNumber: '03010000000', handlingNote: 'Dummy note', printDate: '2026-11-06',
};
const card = (over = {}, f = fmt) => buildProfilePrintCardHtml({ ...base, ...over }, f);
const cust = {
  id: 'D1', monthlySellingAmount: 3000, monthlyPurchaseCost: 1000,
  bills: [{ month: '2026-11', concessionAmount: 100 }],
};

test('1 archived flag fullwidth/zero-width variants read archived, false stays active', () => {
  assert.equal(profileArchiveLabel('ｔｒｕｅ'), 'Profile: Archived');
  assert.equal(profileArchiveLabel('tr\u200bue'), 'Profile: Archived');
  assert.equal(profileArchiveLabel('false'), 'Profile: Active');
});
test('2 archived-since placeholder variants print no since label', () => {
  for (const s of ['N.A.', 'ｎｕｌｌ', '—', 'unknown', 'not-set']) {
    assert.equal(profileArchiveLabel(true, s), 'Profile: Archived', s);
  }
});
test('3 archived-since bidi/control/tatweel marks are stripped', () => {
  assert.equal(profileArchiveLabel(true, '\u202e\u0640\u0007'), 'Profile: Archived');
  assert.equal(profileArchiveLabel(true, '\u202e2026-01-02\u0007'), 'Profile: Archived since 2026-01-02');
});
test('4 service status fullwidth/dot/zero-width variants canonicalise', () => {
  assert.equal(manualServiceStatusBareLabel('ａｃｔｉｖｅ'), 'Active');
  assert.equal(manualServiceStatusBareLabel('not.set'), 'Not chosen');
  assert.equal(manualServiceStatusBareLabel('off\u200bline'), 'Offline');
});
test('5 print placeholder words read Not set', () => {
  for (const s of ['none', 'unknown', 'tbd', '—', '–']) {
    assert.ok(card({ knownAs: s }).includes('<td>Not set</td>'), s);
  }
});
test('6 print placeholder punctuation/fullwidth variants read Not set', () => {
  for (const s of ['N.A.', 'ｎｕｌｌ', 'not-set', 'not_set']) {
    assert.ok(card({ customerName: s }).includes('<h2>Not set'), s);
  }
});
test('7 print control/isolate/soft-hyphen marks are stripped', () => {
  const c = card({ customerName: 'Dummy\u0007\u2066One\u00ad', handlingNote: 'Note\u061c\u0001' });
  assert.ok(c.includes('DummyOne'));
  assert.ok(!/[\u0001\u0007\u2066-\u2069\u00ad\u061c]/.test(c));
});
test('8 print day absurd years are refused', () => {
  assert.equal(validProfilePrintCardDay('9999-01-01'), null);
  assert.equal(validProfilePrintCardDay('1899-12-31'), null);
  assert.equal(validProfilePrintCardDay('2026-11-06'), '2026-11-06');
});
test('9 ledger malformed grouping is refused, proper grouping kept', () => {
  for (const s of ['3,,000', ',3000', '3000,', '3,00,00']) {
    assert.ok(card({ outstanding: s }).includes('Not recorded'), s);
  }
  assert.ok(card({ outstanding: '3,000' }).includes('PKR 3000'));
  assert.ok(card({ outstanding: '1,00,000' }).includes('PKR 100000'));
});
test('10 ledger fullwidth comma/dot read as figures, space/underscore/plus refused', () => {
  assert.ok(card({ outstanding: '3，000' }).includes('PKR 3000'));
  assert.ok(card({ outstanding: '3000．50' }).includes('PKR 3000.5'));
  for (const s of ['3 000', '3_000', '+3000']) {
    assert.ok(card({ outstanding: s }).includes('Not recorded'), s);
  }
});
test('11 sales tax absurd cents render no row, real cents render', () => {
  assert.ok(!card({ salesTaxCents: 1e20 }).includes('Sales tax'));
  assert.ok(card({ salesTaxCents: 19500 }).includes('Sales tax'));
});
test('12 throwing input/last-payment getters still build the card', () => {
  const evil = { ...base };
  Object.defineProperty(evil, 'customerName', { get() { throw new Error('x'); } });
  Object.defineProperty(evil, 'lastPayment', { get() { throw new Error('x'); } });
  const c = buildProfilePrintCardHtml(evil, fmt);
  assert.ok(c && c.includes('Not set') && c.includes('No payment yet'));
});
test('13 formatter output bidi/control marks are stripped', () => {
  const c = card({}, (v) => `\u202ePKR ${v}\u0007`);
  assert.ok(c.includes('PKR 3000'));
  assert.ok(!/[\u202a-\u202e\u0007]/.test(c));
});
test('14 profit malformed money grouping/space/underscore is missing', () => {
  for (const s of ['3,,000', '3 000', '3_000', '+3000', ',3000']) {
    assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: s }), null, s);
  }
  assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: '3,000' }), 2000);
});
test('15 profit absurd money figures are missing', () => {
  assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: 1e20 }), null);
  assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: '99999999999999999999' }), null);
});
test('16 profit absurd months are refused', () => {
  assert.equal(profileMonthlyProfit(cust, {}, '9999-01').month, null);
  assert.equal(profileMonthlyProfit(cust, {}, '1899-12').month, null);
  assert.equal(profileMonthlyProfit(cust, {}, '2026-11').month, '2026-11');
});
test('17 profit invisible-mark month and bill month still match', () => {
  const r = profileMonthlyProfit(
    { ...cust, bills: [{ month: '2026\u200b-11', concessionAmount: 100 }] },
    { customers: [] }, '2026\u0640-11',
  );
  assert.equal(r.month, '2026-11');
  assert.equal(r.hasBill, true);
  assert.equal(r.concession, 100);
});
test('18 profit throwing getters read as missing, never throw', () => {
  const evil = { ...cust };
  Object.defineProperty(evil, 'monthlySellingAmount', { get() { throw new Error('x'); } });
  assert.equal(profileGrossProfit(evil), null);
  const evilBill = { month: '2026-11' };
  Object.defineProperty(evilBill, 'concessionAmount', { get() { throw new Error('x'); } });
  assert.equal(profileMonthlyProfit({ ...cust, bills: [evilBill] }, { customers: [] }, '2026-11').concession, 0);
});
test('19 discount cents must be safe integers, never rounded into a figure', () => {
  const src = readFileSync(join(dir, '..', 'profile-profit.js'), 'utf8');
  assert.ok(src.includes('Number.isSafeInteger(cents)'));
  assert.ok(!src.includes('Math.round(cents)'));
});
test('20 full months invalid time and absurd year are refused', () => {
  assert.equal(fullMonthsSinceConnection('2026-01-15T99:99', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('2026-01-15T24:00', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('9999-01-15', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('2026-01-15', '2026-11-06'), 9);
});
