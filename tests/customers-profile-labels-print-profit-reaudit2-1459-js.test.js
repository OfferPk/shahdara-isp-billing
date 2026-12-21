// Customers profile labels/print-card/profit re-audit 2 JS batch: 20 guards.
// Pattern-fake data only; no real customer data, no sample phone number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { manualServiceStatusBareLabel, profileArchiveLabel } from '../profile-labels.js';
import { buildProfilePrintCardHtml, validProfilePrintCardDay } from '../profile-print-card.js';
import { fullMonthsSinceConnection, profileGrossProfit, profileMonthlyProfit } from '../profile-profit.js';

const fmt = (value) => `PKR ${value}`;
const base = {
  customerName: 'Dummy One', customerNumber: '36', knownAs: 'Dummy',
  mohalla: 'Dummy Mohalla', zone: 'Dummy Zone', packageLabel: '15 Mbps',
  packagePrice: 3000, outstanding: 3000,
  lastPayment: { amount: 3000, date: '2026-10-05' },
  contactNumber: 'dummy-contact', handlingNote: 'Dummy note', printDate: '2026-11-06',
};
const card = (over = {}, f = fmt) => buildProfilePrintCardHtml({ ...base, ...over }, f);
const cust = {
  id: 'D1', monthlySellingAmount: 3000, monthlyPurchaseCost: 1000,
  bills: [{ month: '2026-11', concessionAmount: 100 }],
};

test('1 compound placeholder archived-since prints no since label, real compound kept', () => {
  assert.equal(profileArchiveLabel(true, 'Unknown / N/A'), 'Profile: Archived');
  assert.equal(profileArchiveLabel(true, 'TBD - none'), 'Profile: Archived');
  assert.ok(profileArchiveLabel(true, '2026-01-02 / checked').includes('2026-01-02'));
});
test('2 word-joiner and variation marks are stripped in labels', () => {
  assert.equal(profileArchiveLabel(true, '⁠️'), 'Profile: Archived');
  assert.equal(manualServiceStatusBareLabel('act⁠ive'), 'Active');
  assert.equal(manualServiceStatusBareLabel('off️line'), 'Offline');
});
test('3 archived-since dot/slash/Urdu-digit date prints canonical, impossible kept written', () => {
  assert.equal(profileArchiveLabel(true, '2026.01.02'), 'Profile: Archived since 2026-01-02');
  assert.equal(profileArchiveLabel(true, '۲۰۲۶/۰۱/۰۲'), 'Profile: Archived since 2026-01-02');
  assert.equal(profileArchiveLabel(true, '2026.02.30'), 'Profile: Archived since 2026.02.30');
});
test('4 placeholder and not-chosen status reads Not chosen, unknown word reads Not set', () => {
  assert.equal(manualServiceStatusBareLabel('unknown / n/a'), 'Not chosen');
  assert.equal(manualServiceStatusBareLabel('none'), 'Not chosen');
  assert.equal(manualServiceStatusBareLabel('not chosen'), 'Not chosen');
  assert.equal(manualServiceStatusBareLabel('notset'), 'Not chosen');
  assert.equal(manualServiceStatusBareLabel('banana'), 'Not set');
});
test('5 compound placeholder print fields read missing, real compound kept', () => {
  assert.ok(card({ customerName: 'Unknown / N/A' }).includes('<h2>Not set'));
  assert.ok(card({ knownAs: 'TBD - none' }).includes('<td>Not set</td>'));
  assert.ok(card({ handlingNote: 'Unknown / none' }).includes('No handling note recorded'));
  assert.ok(card({ businessName: 'N/A / unknown' }).includes('<h1>Shahdara ISP</h1>'));
  assert.ok(card({ customerName: 'Not Set Records' }).includes('Not Set Records'));
});
test('6 dot/slash/fullwidth-hyphen print and payment dates canonicalise', () => {
  assert.equal(validProfilePrintCardDay('2026.11.06'), '2026-11-06');
  assert.equal(validProfilePrintCardDay('2026/11/06'), '2026-11-06');
  assert.equal(validProfilePrintCardDay('２０２６－１１－０６'), '2026-11-06');
  assert.equal(validProfilePrintCardDay('2026.02.30'), null);
  assert.ok(card({ lastPayment: { amount: 3000, date: '2026.10.05' } }).includes('2026-10-05'));
});
test('7 zero customer number is missing and hash is never doubled', () => {
  assert.ok(!card({ customerNumber: 0 }).includes('#0'));
  assert.ok(!card({ customerNumber: '000' }).includes('#000'));
  assert.ok(card({ customerNumber: '#36' }).includes('#36'));
  assert.ok(!card({ customerNumber: '#36' }).includes('##36'));
  assert.ok(card({ customerNumber: '036' }).includes('#036'));
});
test('8 currency words around a ledger figure read as the figure', () => {
  assert.ok(card({ outstanding: 'PKR 4,500' }).includes('PKR 4500'));
  assert.ok(card({ outstanding: 'Rs. 4500' }).includes('PKR 4500'));
  assert.ok(card({ outstanding: '4500/-' }).includes('PKR 4500'));
  assert.ok(card({ outstanding: 'PKR unknown' }).includes('Not recorded'));
});
test('9 zero or compound-placeholder contact number reads Not set', () => {
  assert.ok(card({ contactNumber: '000' }).includes('<td>Not set</td>'));
  assert.ok(card({ contactNumber: 'Unknown / N/A' }).includes('<td>Not set</td>'));
  assert.ok(card({}).includes('dummy-contact'));
});
test('10 gone last payment never prints, paid payment prints', () => {
  assert.ok(card({ lastPayment: { amount: 3000, date: '2026-10-05', voided: true } }).includes('No payment yet'));
  assert.ok(card({ lastPayment: { amount: 3000, date: '2026-10-05', status: 'refunded' } }).includes('No payment yet'));
  assert.ok(card({ lastPayment: { amount: 3000, date: '2026-10-05', deleted: '01' } }).includes('No payment yet'));
  assert.ok(card({ lastPayment: { amount: 3000, date: '2026-10-05', status: 'paid' } }).includes('2026-10-05'));
});
test('11 mohalla and zone canonical duplicates print once', () => {
  assert.ok(card({ mohalla: 'Dummy Mohalla', zone: 'dummy-mohalla.' }).includes('<td>Dummy Mohalla</td>'));
  assert.ok(card({}).includes('Dummy Mohalla · Dummy Zone'));
});
test('12 placeholder formatter answer falls back to the plain PKR figure', () => {
  assert.ok(card({}, () => 'N/A').includes('PKR 3000'));
  assert.ok(card({}, (v) => v).includes('PKR 3000'));
  assert.ok(card({}, () => 'Unknown / none').includes('PKR 3000'));
});
test('13 print display compound placeholder falls back, dot date canonicalises', () => {
  assert.ok(card({ printDateDisplay: 'Unknown / N/A' }).includes('Printed on 2026-11-06'));
  assert.ok(card({ printDateDisplay: '2026.11.06' }).includes('Printed on 2026-11-06'));
  assert.ok(card({ printDateDisplay: '6 Nov 2026' }).includes('Printed on 6 Nov 2026'));
});
test('14 impossible timezone offset is not a print date', () => {
  assert.equal(validProfilePrintCardDay('2026-11-06T10:00+99:99'), null);
  assert.equal(validProfilePrintCardDay('2026-11-06T10:00+05:00'), '2026-11-06');
  assert.equal(validProfilePrintCardDay('2026-11-06T10:00+14:60'), null);
});
test('15 currency words around profit figures read as the figure', () => {
  assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: 'PKR 3,000' }), 2000);
  assert.equal(profileGrossProfit({ ...cust, monthlySellingAmount: '3000/-' }), 2000);
  const r = profileMonthlyProfit(
    { ...cust, bills: [{ month: '2026-11', concessionAmount: 'Rs. 100' }] },
    { customers: [] }, '2026-11',
  );
  assert.equal(r.concession, 100);
});
test('16 dot/slash/fullwidth month and bill month match', () => {
  assert.equal(profileMonthlyProfit(cust, { customers: [] }, '2026.11').month, '2026-11');
  const r = profileMonthlyProfit(
    { ...cust, bills: [{ month: '2026/11', concessionAmount: 100 }] },
    { customers: [] }, '２０２６－１１',
  );
  assert.equal(r.hasBill, true);
  assert.equal(profileMonthlyProfit(cust, { customers: [] }, '2026.13').month, null);
});
test('17 gone bill is skipped and the next real bill speaks', () => {
  const r = profileMonthlyProfit(
    { ...cust, bills: [
      { month: '2026-11', concessionAmount: 999, voided: true },
      { month: '2026-11', concessionAmount: 100 },
    ] },
    { customers: [] }, '2026-11',
  );
  assert.equal(r.hasBill, true);
  assert.equal(r.concession, 100);
  assert.equal(profileMonthlyProfit(
    { ...cust, bills: [{ month: '2026-11', concessionAmount: 100, status: 'cancelled' }] },
    { customers: [] }, '2026-11',
  ).hasBill, false);
});
test('18 full months accepts dot/slash/fullwidth dates, refuses impossible', () => {
  assert.equal(fullMonthsSinceConnection('2026.01.15', '2026/11/06'), 9);
  assert.equal(fullMonthsSinceConnection('２０２６－０１－１５', '2026-11-06'), 9);
  assert.equal(fullMonthsSinceConnection('2026.02.30', '2026-11-06'), null);
});
test('19 full months refuses impossible timezone offset', () => {
  assert.equal(fullMonthsSinceConnection('2026-01-15T10:00+99:99', '2026-11-06'), null);
  assert.equal(fullMonthsSinceConnection('2026-01-15T10:00+05:00', '2026-11-06'), 9);
});
test('20 word-joiner month still matches', () => {
  assert.equal(profileMonthlyProfit(cust, { customers: [] }, '2026⁠-11').month, '2026-11');
});
