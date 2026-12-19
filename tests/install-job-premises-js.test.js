// Installation job-cost / cabinet-access / premises-check JS batch pins.
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validJobDate, normalizeJob, normalizeJobList, formatJobCents, jobCsv, jobHtml, jobMohallaKey, buildJobSummary, jobsFiltered } from '../job-cost.js';
import { validCabinetAccessDate, normalizeCabinetAccessList, recordCabinetAccess, annotateCabinetAccess, cabinetAccessByCabinet, cabinetAccessCabinets, cabinetAccessCsv, cabinetAccessText } from '../cabinet-access.js';
import { validPremisesCheckDate, normalizePremisesCheckList, findPremisesCheckRecord, removePremisesCheckRecord, checksForPremisesCustomer, premisesCheckSummaryText, premisesCheckCsv, premisesCustomerChecksHtml } from '../premises-check.js';

const job = { id: 'JOB-1', customerId: 'C-1', customerName: 'Fake One', date: '2026-01-05', mohalla: 'Bani', materials: [{ item: 'onu', qty: 1, unitCostCents: 1000 }], labourMinutes: 30, labourCostCents: 500, transportCostCents: 200, feeCents: 5000, status: 'draft', note: '' };
const cab = { id: 'CA-1', cabinet: 'Cab A', date: '2026-01-05', openedBy: 'Fake', reason: 'install', lockedAgain: true, annotations: [] };
const prem = { id: 'PC-1', customer: 'Fake One', date: '2026-01-05', onu: 'good', router: 'watch', adapter: 'poor', note: '' };

test('1 job date strict, Urdu digits accepted', () => {
  assert.equal(validJobDate('2026-01-05junk'), null);
  assert.equal(validJobDate('2026-01-05T99:99'), null);
  assert.equal(validJobDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
});
test('2 job plain decimal money/qty/labour only, Urdu digits ok', () => {
  assert.equal(normalizeJob({ ...job, feeCents: '۵۰۰۰' }).feeCents, 5000);
  assert.equal(normalizeJob({ ...job, feeCents: ' ' }).feeCents, null);
  assert.equal(normalizeJob({ ...job, labourMinutes: ' ' }).labourMinutes, null);
  assert.equal(normalizeJob({ ...job, feeCents: '0x1388' }), null);
  assert.equal(normalizeJob({ ...job, feeCents: '5e3' }), null);
  assert.equal(normalizeJob({ ...job, feeCents: [5000] }), null);
});
test('3 job overflow line total refused', () => {
  assert.equal(normalizeJob({ ...job, materials: [{ item: 'onu', qty: 1e15, unitCostCents: 1e15 }] }), null);
});
test('4 other material blank label falls back', () => {
  assert.equal(normalizeJob({ ...job, materials: [{ item: 'other', label: '', qty: 1, unitCostCents: 100 }] }).materials[0].label, 'Other material');
});
test('5 job bidi/ZWSP forged id collapses, html clean', () => {
  assert.equal(normalizeJobList([job, { ...job, id: 'JOB-1\u202e' }]).length, 1);
  assert.ok(!jobHtml([{ ...job, customerName: "a'b\u202e" }]).includes('\u202e'));
  assert.match(jobHtml([{ ...job, customerName: "a'b" }]), /a&#39;b/);
});
test('6 formatJobCents non-finite/non-number not recorded', () => {
  for (const v of [NaN, Infinity, '5000', true]) assert.equal(formatJobCents(v), 'Not recorded');
});
test('7 job csv formula neutralised and CR quoted', () => {
  assert.match(jobCsv([{ ...job, customerName: '=2+5' }]), /,'=2\+5,/);
  assert.match(jobCsv([{ ...job, customerName: 'a\rb' }]), /"a\rb"/);
});
test('8 mohalla proto-forge safe, spacing folded', () => {
  assert.equal(jobMohallaKey('__proto__'), '__PROTO__');
  assert.equal(jobMohallaKey('constructor'), 'CONSTRUCTOR');
  assert.equal(jobMohallaKey('Gulshan  Town'), 'GULSHAN TOWN');
  assert.equal(buildJobSummary([{ ...job, mohalla: '__proto__' }]).byMohalla.__PROTO__.sheets, 1);
});
test('9 job status/item case and space canonical', () => {
  assert.equal(normalizeJob({ ...job, status: ' Draft ' }).status, 'draft');
  assert.equal(normalizeJob({ ...job, materials: [{ item: 'ONU', qty: 1, unitCostCents: 100 }] }).materials[0].item, 'onu');
  assert.equal(jobsFiltered([job], { status: 'Draft' }).length, 1);
});
test('10 cabinet Urdu-digit date', () => {
  assert.equal(validCabinetAccessDate('۲۰۲۶-۰۱-۰۵'), true);
  assert.equal(recordCabinetAccess([], { ...cab, date: '۲۰۲۶-۰۱-۰۵' })[0].date, '2026-01-05');
});
test('11 cabinet bidi forged id collapses, text clean', () => {
  assert.equal(normalizeCabinetAccessList([cab, { ...cab, id: 'CA-1\u200b' }]).length, 1);
  assert.ok(!cabinetAccessText({ ...cab, cabinet: 'A\u202eB' }).includes('\u202e'));
});
test('12 cabinet spacing canonical in lookup and list', () => {
  assert.equal(cabinetAccessByCabinet([cab], 'Cab  A').length, 1);
  assert.deepEqual(cabinetAccessCabinets([cab, { ...cab, id: 'CA-2', cabinet: 'Cab  A' }]), ['Cab A']);
});
test('13 locked-again 1 and Urdu yes count, maybe does not', () => {
  assert.equal(recordCabinetAccess([], { ...cab, lockedAgain: 1 })[0].lockedAgain, true);
  assert.equal(recordCabinetAccess([], { ...cab, lockedAgain: 'ہاں' })[0].lockedAgain, true);
  assert.equal(recordCabinetAccess([], { ...cab, lockedAgain: 'maybe' })[0].lockedAgain, false);
});
test('14 cabinet exact duplicate annotation deduped', () => {
  const once = annotateCabinetAccess([cab], 'CA-1', { date: '2026-01-06', note: 'x' });
  assert.equal(annotateCabinetAccess(once, 'CA-1', { date: '2026-01-06', note: 'x' })[0].annotations.length, 1);
});
test('15 annotation before opening refused/filtered', () => {
  assert.equal(annotateCabinetAccess([cab], 'CA-1', { date: '2020-01-01', note: 'x' })[0].annotations.length, 0);
  assert.equal(normalizeCabinetAccessList([{ ...cab, annotations: [{ date: '2020-01-01', note: 'x' }] }])[0].annotations.length, 0);
});
test('16 cabinet csv formula neutralised', () => {
  assert.match(cabinetAccessCsv([{ ...cab, reason: '=cmd' }]), /"'=cmd"/);
});
test('17 premises Urdu-digit and padded date canonical', () => {
  assert.equal(validPremisesCheckDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
  assert.equal(validPremisesCheckDate(' 2026-01-05 '), '2026-01-05');
});
test('18 premises id trim/bidi in find/remove/dedupe', () => {
  assert.ok(findPremisesCheckRecord([prem], ' PC-1 '));
  assert.equal(removePremisesCheckRecord([prem], ' PC-1 ').length, 0);
  assert.equal(normalizePremisesCheckList([prem, { ...prem, id: 'PC-1\u200b' }]).length, 1);
});
test('19 premises customer spacing canonical', () => {
  assert.equal(checksForPremisesCustomer([prem], 'Fake  One').length, 1);
  assert.match(premisesCheckSummaryText([prem, { ...prem, id: 'PC-2', customer: 'Fake  One' }]), /across 1 customer/);
});
test('20 premises csv formula/CR and html quote/bidi', () => {
  assert.match(premisesCheckCsv([{ ...prem, customer: '=x', note: 'a\rb' }]), /,'=x,/);
  assert.match(premisesCheckCsv([{ ...prem, note: 'a\rb' }]), /"a\rb"/);
  const html = premisesCustomerChecksHtml([{ ...prem, customer: "a'b\u202e" }], "a'b\u202e");
  assert.match(html, /a&#39;b/);
  assert.ok(!html.includes('\u202e'));
});
