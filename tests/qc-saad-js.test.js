import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeSaadVisits, sanitizeSaadPayments, buildVisitFields, buildPaymentFields,
  visitHours, formatHours, visitTypeLabel, paymentTypeLabel, visitWhereLabel,
  addSaadVisit, deleteSaadVisit, filterSaadVisits, buildMonthlySaadSummary,
  syncSaadPaymentLedgers, monthOf,
} from '../saad-visits.js';
import {
  validNightVisitPairDate, validNightVisitPairReturnTime, recordNightVisitPair,
  normalizeNightVisitPairList, addNightVisitPairAnnotation, recordNightVisitReturn,
  unpairedNightVisits, nightVisitPairCsv, nightVisitPairAreas,
} from '../night-visit-pair.js';
import {
  normalizeVisitLanguage, normalizeVisitLanguageList, recordVisitLanguage,
  visitLanguagesForCustomer, visitLanguageCustomers, visitLanguagesObserved,
  visitLanguageCsv,
} from '../visit-language.js';

const CUST = [{ id: 'c-1', customerNumber: 7, name: 'Test Customer A', mohalla: 'Area A' }];
const VISIT = { date: '2026-12-10', type: 'splicing', customerId: 'c-1', area: '', fiberMeters: '', startTime: '09:00', endTime: '11:00', hoursWorked: '', ticketId: '', note: '' };
const PAIR = { id: 'NV-1', visitRef: 'V-1', date: '2026-12-10', staffA: 'Worker A', staffB: 'Worker B', area: 'Area A', returnTime: '', annotations: [] };
const VL = { id: 'VL-1', customer: 'Test Customer A', visitDate: '2026-12-10', language: 'Punjabi', note: '' };

test('1 saad invalid calendar dates refused everywhere', () => {
  assert.equal(sanitizeSaadVisits([{ id: 'SV-1', date: '2026-02-30', type: 'splicing', hoursWorked: 2 }]).length, 0);
  assert.throws(() => buildVisitFields({ ...VISIT, date: '2026-13-01' }, { customers: CUST }), /valid visit date/);
  assert.equal(monthOf('2026-02-30'), '');
  assert.equal(monthOf('2024-02-29'), '2024-02');
});
test('2 saad Urdu digits folded in date/time/hours/amount', () => {
  const v = buildVisitFields({ ...VISIT, date: '۲۰۲۶-۱۲-۱۰', startTime: '۰۹:۰۰', endTime: '۱۱:۳۰' }, { customers: CUST });
  assert.equal(v.date, '2026-12-10'); assert.equal(v.hoursWorked, 2.5);
  assert.equal(buildPaymentFields({ date: '2026-12-10', type: 'salary', amount: '۵,۰۰۰' }).amount, 5000);
});
test('3 saad duplicate/empty ids deduped, sync mirror matches summary', () => {
  assert.deepEqual(sanitizeSaadVisits([
    { id: 'SV-1', date: '2026-12-10', type: 'splicing', hoursWorked: 2 },
    { id: 'sv-1', date: '2026-12-11', type: 'install', hoursWorked: 3 },
    { id: '', date: '2026-12-11', type: 'install', hoursWorked: 3 },
  ]).map((v) => v.id), ['SV-1']);
  const pays = [
    { id: 'SP-1', date: '2026-12-10', type: 'salary', amount: 100 },
    { id: 'SP-1', date: '2026-12-10', type: 'salary', amount: 200 },
  ];
  assert.equal(sanitizeSaadPayments(pays).length, 1);
  const r = syncSaadPaymentLedgers([], [], pays, new Date('2026-12-19T00:00:00Z'));
  assert.equal(r.expenses[0].amount, buildMonthlySaadSummary([], pays, '2026-12').salaryTotal);
});
test('4 saad bool/array numerics rejected', () => {
  const v = sanitizeSaadVisits([{ id: 'SV-1', date: '2026-12-10', type: 'splicing', hoursWorked: true, fiberMeters: [] }])[0];
  assert.equal(v.hoursWorked, null); assert.equal(v.fiberMeters, null);
  assert.equal(sanitizeSaadPayments([{ id: 'SP-1', date: '2026-12-10', type: 'salary', amount: true }]).length, 0);
  assert.throws(() => buildPaymentFields({ date: '2026-12-10', type: 'salary', amount: [] }), /positive PKR/);
});
test('5 saad customerNumber object/bool never displayed', () => {
  assert.equal(sanitizeSaadVisits([{ id: 'SV-1', date: '2026-12-10', type: 'splicing', customerName: 'Test A', customerNumber: {}, hoursWorked: 2 }])[0].customerNumber, null);
  assert.equal(visitWhereLabel({ customerName: 'Test A', customerNumber: true }), 'Test A');
  assert.equal(visitWhereLabel({ customerName: 'Test A', customerNumber: '۱۲' }), 'Test A (#12)');
});
test('6 saad visitHours/formatHours guards', () => {
  assert.equal(visitHours({ hoursWorked: -3 }), 0);
  assert.equal(visitHours({ hoursWorked: '', startTime: '09:00', endTime: '11:00' }), 2);
  assert.equal(visitHours({ hoursWorked: true }), 0);
  assert.equal(formatHours(-2), '0'); assert.equal(formatHours(true), '0'); assert.equal(formatHours('۳.۵'), '3.5');
});
test('7 saad type fold and safe labels', () => {
  assert.equal(sanitizeSaadVisits([{ id: 'SV-1', date: '2026-12-10', type: ' Splicing ', hoursWorked: 2 }]).length, 1);
  assert.equal(buildPaymentFields({ date: '2026-12-10', type: 'Salary', amount: 100 }).type, 'salary');
  assert.equal(visitTypeLabel({}), '—'); assert.equal(visitTypeLabel(' splicing '), 'Splicing');
  assert.equal(paymentTypeLabel(true), '—');
});
test('8 saad null/non-array inputs give proper errors, no crash', () => {
  assert.throws(() => buildVisitFields(null), /valid visit date/);
  assert.throws(() => buildVisitFields(VISIT, { customers: 'x', ticketIds: 'y' }), /Pick a customer/);
  assert.throws(() => buildPaymentFields(null), /valid payment date/);
});
test('9 saad id whitespace/case fold on delete', () => {
  const list = addSaadVisit([], VISIT, { customers: CUST });
  assert.equal(deleteSaadVisit(list, ' sv-1 ').length, 0);
});
test('10 saad places/filter fold duplicates and Urdu month', () => {
  const rows = [
    { id: 'SV-1', date: '2026-12-10', type: 'splicing', area: 'Mohalla  A', hoursWorked: 1 },
    { id: 'SV-2', date: '2026-12-10', type: 'install', area: 'mohalla a', hoursWorked: 1 },
  ];
  assert.deepEqual(buildMonthlySaadSummary(rows, [], '2026-12').perDay[0].places, ['Mohalla A']);
  assert.equal(filterSaadVisits(rows, { month: '۲۰۲۶-۱۲', type: 'Splicing' }).length, 1);
});
test('11 night Urdu date/time folded and stored ASCII', () => {
  assert.equal(validNightVisitPairDate('۲۰۲۶-۱۲-۱۰'), true);
  assert.equal(validNightVisitPairReturnTime('۲۳:۱۵'), true);
  assert.equal(recordNightVisitPair([], { ...PAIR, date: '۲۰۲۶-۱۲-۱۰' })[0].date, '2026-12-10');
});
test('12 night same staff folded is not a pair', () => {
  assert.equal(normalizeNightVisitPairList([{ ...PAIR, staffB: 'worker  a' }]).length, 0);
  assert.equal(recordNightVisitPair([], { ...PAIR, staffB: 'WORKER A' }), null);
});
test('13 night duplicate visitRef/id-case refused', () => {
  assert.equal(normalizeNightVisitPairList([PAIR, { ...PAIR, id: 'NV-2', staffB: 'Worker C' }]).length, 1);
  assert.equal(normalizeNightVisitPairList([PAIR, { ...PAIR, id: 'nv-1', visitRef: 'V-2' }]).length, 1);
  assert.equal(recordNightVisitPair([PAIR], { ...PAIR, id: 'NV-9', visitRef: ' v-1 ' }).length, 1);
});
test('14 night duplicate annotation deduped, invalid leaves list unchanged', () => {
  let list = addNightVisitPairAnnotation([PAIR], 'NV-1', { date: '2026-12-11', note: 'ok' });
  list = addNightVisitPairAnnotation(list, 'NV-1', { date: '2026-12-11', note: ' OK ' });
  assert.equal(list[0].annotations.length, 1);
  const before=[PAIR]; assert.equal(addNightVisitPairAnnotation(before, 'NV-1', { date: 'bad', note: 'x' }), before);
  assert.equal(recordNightVisitReturn(before, 'NV-1', '99:99', '2026-12-10'), before);
});
test('15 night unpaired excludes deleted, keys ref+date', () => {
  assert.deepEqual(unpairedNightVisits([
    { visitRef: 'V-9', date: '2026-12-10', deleted: true },
    { visitRef: 'V-9', date: '2026-12-11' },
    { visitRef: 'V-8', date: '2026-12-10', status: 'cancelled' },
  ], [], '', '').map((r) => r.date), ['2026-12-11']);
  assert.equal(unpairedNightVisits([{ visitRef: 'V-1', date: '2026-12-12' }], [PAIR], '', '').length, 1);
  assert.equal(unpairedNightVisits([{ visitRef: 'v-1', date: '2026-12-10' }], [PAIR], '', '').length, 0);
});
test('16 night CSV formula guard and area fold', () => {
  assert.match(nightVisitPairCsv([{ ...PAIR, area: '=SUM(A1)' }]), /"'=SUM\(A1\)"/);
  assert.deepEqual(nightVisitPairAreas([PAIR, { ...PAIR, id: 'NV-2', visitRef: 'V-2', area: 'area  a' }]), ['Area A']);
});
test('17 visit-language Urdu date folded', () => {
  assert.equal(normalizeVisitLanguage({ ...VL, visitDate: '۲۰۲۶-۱۲-۱۰' }).visitDate, '2026-12-10');
});
test('18 visit-language customer fold lookup/list', () => {
  assert.equal(visitLanguagesForCustomer([VL], 'test  customer a').length, 1);
  assert.deepEqual(visitLanguageCustomers([VL, { ...VL, id: 'VL-2', customer: 'TEST  CUSTOMER A', language: 'Urdu' }]), ['Test Customer A']);
});
test('19 visit-language language fold/bidi in observed', () => {
  assert.deepEqual(visitLanguagesObserved([VL, { ...VL, id: 'VL-2', language: 'punjabi\u202e', customer: 'Test B' }]), ['Punjabi']);
});
test('20 visit-language CSV formula and identity dedupe', () => {
  assert.match(visitLanguageCsv([{ ...VL, customer: '=SUM(A1)' }]), /"'=SUM\(A1\)"/);
  assert.equal(normalizeVisitLanguageList([VL, { ...VL, id: 'VL-2' }]).length, 1);
  assert.equal(normalizeVisitLanguageList([VL, { ...VL, id: 'vl-1', language: 'Urdu' }]).length, 1);
  assert.equal(recordVisitLanguage([VL], { ...VL, id: 'VL-9' }).length, 1);
});
