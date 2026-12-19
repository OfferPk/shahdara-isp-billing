import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidBillMonth, ageingBucketForBill, ageingBucketForMonths, ageingMohallaKey,
  buildReceivablesAgeing, ageingSummary, ageingHtml, ageingCsv, ageingFilename,
} from '../receivables-ageing.js';
import {
  downgradeCreditAmountCents, normalizeDowngradeCredit, normalizeDowngradeCreditList,
  totalDowngradeCreditsCents, downgradeCreditCsv,
} from '../downgrade-credits.js';
import {
  canonicalCreditMohalla, isValidCreditMonth, monthHoursFor, creditForPrice,
  normalizeOutageCredit, buildOutageCreditSummary, markCreditApplied,
  filterOutageCredits, outageCreditCsv, outageCreditFilename,
} from '../outage-credits.js';

// Pattern-fake data only.
const entry = (o = {}) => ({ customerId: 'c1', customerName: 'Ayesha', mohalla: 'Bani', billMonth: '2026-11', amount: 500000, ...o });
const credit = (o = {}) => ({ id: 'DC-1', customerId: 'CUST-76', customerName: 'Orient school', oldPackage: '20 Mbps', newPackage: '10 Mbps', downgradeDate: '2026-11-10', daysUnused: 10, dailyRateCents: 5000, paidForUnusedDaysCents: 60000, ...o });
const BASE = { id: 'OC-1', outageId: 'O22-1', outageLabel: 'Main splitter down', month: '2026-01', downtimeHours: 48, thresholdHours: 12, affectedMohallas: ['Bani'], customers: [{ customerId: 'C1', customerName: 'Ayesha', mohalla: 'Mohalla Bani', monthlyPriceCents: 150000 }] };

test('1 ageing amount: bool is not 1 cent, Urdu-digit amount counts', () => {
  assert.equal(buildReceivablesAgeing([entry({ amount: true })], '2026-11').totalOutstanding, 0);
  assert.equal(buildReceivablesAgeing([entry({ amount: '۵۰۰۰۰۰' })], '2026-11').totalOutstanding, 500000);
});
test('2 ageing month: Urdu-digit bill month ages instead of unaged', () => {
  assert.equal(isValidBillMonth('۲۰۲۶-۱۱'), true);
  assert.equal(ageingBucketForBill('۲۰۲۶-۱۰', '2026-11'), 'one');
});
test('3 ageing mohalla: placeholder is Unassigned, caller key trimmed', () => {
  assert.equal(ageingMohallaKey('N/A'), 'UNASSIGNED');
  assert.equal(ageingMohallaKey('Mohalla'), 'UNASSIGNED');
  const view = buildReceivablesAgeing([entry({ mohallaKey: ' BANI ', mohallaLabel: ' Bani ' }), entry({ customerId: 'c2' })], '2026-11');
  assert.equal(view.mohallaTotals.length, 1);
});
test('4 ageing bucket: fractional age is unknown, not 3+ months', () => {
  assert.equal(ageingBucketForMonths(1.5), null);
  assert.equal(ageingBucketForMonths(3), 'threePlus');
});
test('5 ageing CSV: formula-leading name is neutralised', () => {
  const entries = [entry({ customerName: '=2+5' })];
  assert.match(ageingCsv(buildReceivablesAgeing(entries, '2026-11'), entries), /'=2\+5/);
});
test('6 ageing CSV: non-outstanding and null rows do not break reconcile', () => {
  const entries = [entry(), entry({ customerId: 'c2', customerName: 'Zero', amount: 0 }), null];
  const csv = ageingCsv(buildReceivablesAgeing(entries, '2026-11'), entries);
  assert.doesNotMatch(csv, /Zero/);
});
test('7 ageing display: placeholder customer name shows a dash', () => {
  assert.doesNotMatch(ageingHtml(buildReceivablesAgeing([entry({ customerName: 'N/A' })], '2026-11')), />N\/A</);
});
test('8 ageing guards: tampered view summary and filename are safe', () => {
  assert.equal(ageingSummary({ valid: true, asOfMonth: '2026-11', buckets: {} }), null);
  assert.equal(ageingFilename({ asOfMonth: '../../x' }), 'receivables-ageing-unknown.csv');
});
test('9 downgrade identity: placeholder and bool ids/packages refused', () => {
  assert.equal(normalizeDowngradeCredit(credit({ id: 'N/A' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ id: true })), null);
  assert.equal(normalizeDowngradeCredit(credit({ customerId: 'not set' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: 'N/A' })), null);
});
test('10 downgrade list: duplicate and bidi-forged id counted once', () => {
  assert.equal(totalDowngradeCreditsCents([credit(), credit()]), 50000);
  assert.equal(normalizeDowngradeCreditList([credit(), credit({ id: 'DC-\u202e1' })]).length, 1);
});
test('11 downgrade package: same-speed spacing variant and upgrade refused', () => {
  assert.equal(normalizeDowngradeCredit(credit({ newPackage: '20  Mbps' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: '10 Mbps', newPackage: '20 Mbps' })), null);
});
test('12 downgrade money: Urdu-digit rate reads, placeholder stored credit refused', () => {
  assert.equal(downgradeCreditAmountCents({ dailyRate: '۵۰' }, 'dailyRateCents', 'dailyRate'), 5000);
  assert.equal(normalizeDowngradeCredit(credit({ creditAmount: 'N/A' })), null);
});
test('13 downgrade placeholders: applied bill and customer name fall back', () => {
  assert.equal(normalizeDowngradeCredit(credit({ appliedBillId: 'N/A' })).appliedBillId, '');
  assert.doesNotMatch(downgradeCreditCsv([credit({ customerName: 'N/A' })]), /,N\/A,/);
});
test('14 downgrade CSV: formula-leading name is neutralised', () => {
  assert.match(downgradeCreditCsv([credit({ customerName: '=cmd' })]), /'=cmd/);
});
test('15 outage numbers: bool refused, Urdu digits and Urdu month read', () => {
  assert.equal(normalizeOutageCredit({ ...BASE, downtimeHours: true }), null);
  assert.equal(creditForPrice(true, 48, 744), null);
  const record = normalizeOutageCredit({ ...BASE, downtimeHours: '۴۸', customers: [{ customerId: 'C1', mohalla: 'Bani', monthlyPrice: '۱۵۰۰' }] });
  assert.equal(record.credits[0].creditCents, 9677);
  assert.equal(isValidCreditMonth('۲۰۲۶-۰۱'), true);
  assert.equal(monthHoursFor('۲۰۲۶-۰۱'), 744);
});
test('16 outage mohalla: placeholder refused, double-space key collapses', () => {
  assert.equal(canonicalCreditMohalla('N/A'), null);
  assert.equal(canonicalCreditMohalla('Mohalla'), null);
  assert.equal(canonicalCreditMohalla('Bani  Town').key, canonicalCreditMohalla('Bani Town').key);
  assert.equal(normalizeOutageCredit({ ...BASE, id: 'N/A' }), null);
});
test('17 outage duplicates: customer row and record id counted once', () => {
  assert.equal(normalizeOutageCredit({ ...BASE, customers: [BASE.customers[0], BASE.customers[0]] }).credits.length, 1);
  const record = normalizeOutageCredit(BASE);
  assert.equal(buildOutageCreditSummary([record, record]).totalCreditCents, 9677);
});
test('18 outage stored rows: tampered credit reconciles, outsider excluded', () => {
  const tampered = normalizeOutageCredit(BASE);
  tampered.credits[0].creditCents = 999999;
  assert.equal(normalizeOutageCredit(tampered).credits[0].creditCents, 9677);
  const outsider = normalizeOutageCredit(BASE);
  outsider.credits[0].mohalla = 'Kishti';
  const reread = normalizeOutageCredit(outsider);
  assert.equal(reread.credits.length, 0);
  assert.equal(reread.excluded[0].reason, 'outside affected mohallas');
});
test('19 outage status: case folds, placeholder reference stays planned', () => {
  const applied = normalizeOutageCredit(BASE);
  applied.credits[0].status = 'APPLIED';
  applied.credits[0].concessionRef = 'BILL-1';
  assert.equal(normalizeOutageCredit(applied).credits[0].status, 'applied');
  const forged = normalizeOutageCredit(BASE);
  forged.credits[0].status = 'applied';
  forged.credits[0].concessionRef = 'N/A';
  assert.equal(normalizeOutageCredit(forged).credits[0].status, 'planned');
  const list = [normalizeOutageCredit(BASE)];
  assert.equal(markCreditApplied(list, 'OC-1', 'C1', 'N/A')[0].credits[0].status, 'planned');
});
test('20 outage guards: CSV formula, bad filename date, null filters', () => {
  const record = normalizeOutageCredit({ ...BASE, customers: [{ customerId: 'C1', customerName: '=cmd', mohalla: 'Bani', monthlyPriceCents: 150000 }] });
  assert.match(outageCreditCsv([record]), /'=cmd/);
  assert.equal(outageCreditFilename('2026-02-30'), 'outage-credits-outage-credits.csv');
  assert.equal(filterOutageCredits([record], null).length, 1);
});
