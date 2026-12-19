// QC name-prefix lookup / insurance claim / licence tracker JS batch
// (2026-12-19): archived-spelling, duplicate-id case-variant,
// placeholder/invisible, strict-number, label-fold, forged-row,
// Urdu-digit, unsafe-amount, status-fold and CSV-formula guards.
// Pattern-fake data only; no real customer, claim, or licence record.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  namePrefixLookupMohalla,
  namePrefixLookupMatches,
  namePrefixLookupLineText,
  namePrefixLookupHtml,
} from '../name-prefix-lookup.js';
import {
  validInsuranceClaimDay,
  foldInsuranceClaimStatus,
  normalizeInsuranceClaim,
  normalizeInsuranceClaimList,
  findInsuranceClaim,
  removeInsuranceClaim,
  insuranceClaimAssets,
  insuranceClaimCsv,
} from '../insurance-claim.js';
import {
  normalizeLicence,
  normalizeLicenceList,
  findLicence,
  removeLicence,
  markLicenceRenewed,
  licenceHtml,
  licenceCsv,
} from '../licence-tracker.js';

const ZW = '\u200b\u200c\ufeff';
const cust = (over = {}) => ({ id: 'CUST-1', name: 'Raja One', customerNumber: 1, mohalla: 'Mohalla Bani', ...over });
const claim = (over = {}) => ({
  id: 'IC-1', assetRef: 'Main UPS', incidentDate: '2026-10-20', claimDate: '2026-10-22',
  amountClaimed: 15000, status: 'filed', amountSettled: null, ...over,
});
const lic = (over = {}) => ({
  id: 'LC-1', toolName: 'Billing app', provider: 'Vendor A', renewalDate: '2026-06-01',
  cost: 'Rs 5000/year', renewalNote: 'Pay before June', status: 'active', renewedDate: '', ...over,
});

test('NP1 archived spelling folds: false/no show, yes/true/1 hide', () => {
  assert.equal(namePrefixLookupMatches([cust({ archived: 'false' })], 'ra').length, 1);
  assert.equal(namePrefixLookupMatches([cust({ archived: 'no' })], 'ra').length, 1);
  assert.equal(namePrefixLookupMatches([cust({ archived: 0 })], 'ra').length, 1);
  assert.equal(namePrefixLookupMatches([cust({ archived: 'yes' })], 'ra').length, 0);
  assert.equal(namePrefixLookupMatches([cust({ archived: 'true' })], 'ra').length, 0);
  assert.equal(namePrefixLookupMatches([cust({ archived: 1 })], 'ra').length, 0);
  assert.equal(namePrefixLookupMatches([cust({ archived: true })], 'ra').length, 0);
});

test('NP2 a duplicate customer id case-variant lists once', () => {
  const matches = namePrefixLookupMatches([cust(), cust({ id: 'cust-1', name: 'Raja Two' })], 'ra');
  assert.deepEqual(matches.map((m) => m.id), ['CUST-1']);
});

test('NP3 placeholder or invisible-only name/id never lists', () => {
  const list = [
    cust({ name: ZW }),
    cust({ id: 'CUST-2', name: '---' }),
    cust({ id: '---', name: 'Raja Three' }),
    cust({ id: 'CUST-4', name: 'N/A' }),
  ];
  assert.deepEqual(namePrefixLookupMatches(list, 'ra'), []);
  assert.deepEqual(namePrefixLookupMatches([cust({ name: '---' })], '--'), []);
});

test('NP4 placeholder mohalla falls to area, then Unassigned', () => {
  assert.equal(namePrefixLookupMohalla({ mohalla: 'N/A', area: 'Mohalla Old' }), 'Mohalla Old');
  assert.equal(namePrefixLookupMohalla({ mohalla: ZW }), 'Unassigned');
  assert.equal(namePrefixLookupLineText({ name: 'Raja One', mohalla: '---' }), 'Raja One — Unassigned');
});

test('NP5 customer number is strict; Urdu digit string folds', () => {
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: true })], 'ra')[0].customerNumber, 0);
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: '0x10' })], 'ra')[0].customerNumber, 0);
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: '1e3' })], 'ra')[0].customerNumber, 0);
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: [5] })], 'ra')[0].customerNumber, 0);
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: '۱۲' })], 'ra')[0].customerNumber, 12);
  assert.equal(namePrefixLookupMatches([cust({ customerNumber: 7 })], 'ra')[0].customerNumber, 7);
});

test('NP6 status labels fold case/separator, string label works, dues text trims', () => {
  const matches = namePrefixLookupMatches([cust()], 'ra');
  const html = namePrefixLookupHtml(matches, { 'CUST-1': '  Rs 500 due  ' }, { 'CUST-1': ['overdue'] });
  assert.match(html, /qc-dues-overdue/);
  assert.match(html, /Rs 500 due/);
  assert.doesNotMatch(html, / {2}Rs 500/);
  const html2 = namePrefixLookupHtml(matches, { 'CUST-1': ZW }, { 'CUST-1': 'PAID-UP' });
  assert.match(html2, /qc-name-paid-up/);
  assert.equal((html2.match(/qc-cust-meta/g) || []).length, 1);
});

test('NP7 forged or duplicate html rows are skipped, never crash', () => {
  const html = namePrefixLookupHtml([
    { id: '', name: '', mohalla: '' },
    { id: 'CUST-1', name: 'Raja One', mohalla: 'Mohalla Bani' },
    { id: 'cust-1', name: 'Raja Two', mohalla: 'Mohalla Bani' },
    null,
    { name: 'No Id', mohalla: 'Mohalla Bani' },
  ]);
  assert.equal((html.match(/npl-row/g) || []).length, 1);
  assert.match(html, /Raja One/);
});

test('IC8 Urdu and fullwidth digit money folds', () => {
  const clean = normalizeInsuranceClaim(claim({ amountClaimed: '۱۵۰۰۰', amountSettled: '７５００' }));
  assert.equal(clean.amountClaimed, 15000);
  assert.equal(clean.amountSettled, 7500);
});

test('IC9 unsafe huge amounts are refused', () => {
  assert.equal(normalizeInsuranceClaim(claim({ amountClaimed: '99999999999999999999' })), null);
  assert.equal(normalizeInsuranceClaim(claim({ amountSettled: 1e21 })), null);
});

test('IC10 duplicate claim id case-variant once; find/remove fold', () => {
  assert.equal(normalizeInsuranceClaimList([claim(), claim({ id: 'ic-1', amountClaimed: 999 })]).length, 1);
  assert.equal(findInsuranceClaim([claim()], 'ic-1').id, 'IC-1');
  assert.deepEqual(removeInsuranceClaim([claim()], 'ic-1'), []);
});

test('IC11 placeholder id/asset refused; asset whitespace is one canonical row', () => {
  assert.equal(normalizeInsuranceClaim(claim({ id: '---' })), null);
  assert.equal(normalizeInsuranceClaim(claim({ assetRef: ZW })), null);
  assert.equal(normalizeInsuranceClaim(claim({ assetRef: 'N/A' })), null);
  assert.deepEqual(
    insuranceClaimAssets([claim({ assetRef: 'Main  UPS' }), claim({ id: 'IC-2', assetRef: 'Main UPS' })]),
    ['Main UPS'],
  );
});

test('IC12 status separator and number spellings fold', () => {
  assert.equal(foldInsuranceClaimStatus('in-review'), 'in review');
  assert.equal(foldInsuranceClaimStatus('In  Review'), 'in review');
  assert.equal(foldInsuranceClaimStatus('under_review'), 'in review');
  assert.equal(foldInsuranceClaimStatus(4), 'settled');
  assert.equal(foldInsuranceClaimStatus('some day maybe'), 'filed');
});

test('IC13 CSV formula cells are neutralised, plain negative exempt', () => {
  const csv = insuranceClaimCsv([claim({ assetRef: '=2+5' }), claim({ id: 'IC-2', assetRef: '-500' })]);
  assert.match(csv, /"'=2\+5"/);
  assert.match(csv, /"-500"/);
  assert.doesNotMatch(csv, /"'-500"/);
});

test('IC14 blank-whitespace settled means not settled, claim kept', () => {
  assert.equal(normalizeInsuranceClaim(claim({ amountSettled: '   ' })).amountSettled, null);
  assert.equal(normalizeInsuranceClaim(claim({ amountSettled: ZW })).amountSettled, null);
});

test('IC15 Urdu-digit dates fold to canonical', () => {
  assert.equal(validInsuranceClaimDay('۲۰۲۶-۱۱-۰۵'), true);
  const clean = normalizeInsuranceClaim(claim({ incidentDate: '۲۰۲۶-۱۰-۲۰', claimDate: '۲۰۲۶-۱۰-۲۲' }));
  assert.equal(clean.incidentDate, '2026-10-20');
  assert.equal(clean.claimDate, '2026-10-22');
});

test('LC16 licence status case folds', () => {
  assert.equal(normalizeLicence(lic({ status: 'Renewed' })).status, 'renewed');
  assert.equal(normalizeLicence(lic({ status: 'RENEWED' })).status, 'renewed');
  assert.equal(normalizeLicence(lic({ status: 'expired' })).status, 'active');
});

test('LC17 duplicate licence id case-variant once; find/remove/mark fold', () => {
  assert.equal(normalizeLicenceList([lic(), lic({ id: 'lc-1', toolName: 'Other' })]).length, 1);
  assert.equal(findLicence([lic()], 'lc-1').id, 'LC-1');
  assert.deepEqual(removeLicence([lic()], 'lc-1'), []);
  assert.equal(markLicenceRenewed([lic()], 'lc-1', '2026-05-20')[0].status, 'renewed');
});

test('LC18 placeholder id/tool refused, optional placeholder dropped, tool canonical', () => {
  assert.equal(normalizeLicence(lic({ id: '---' })), null);
  assert.equal(normalizeLicence(lic({ toolName: ZW })), null);
  assert.equal(normalizeLicence(lic({ toolName: 'N/A' })), null);
  const clean = normalizeLicence(lic({ provider: '---', cost: ZW, renewalNote: 'N/A' }));
  assert.equal(clean.provider, '');
  assert.equal(clean.cost, '');
  assert.equal(clean.renewalNote, '');
  assert.equal(normalizeLicence(lic({ toolName: 'Billing  app' })).toolName, 'Billing app');
});

test('LC19 licence HTML escapes the single-quote entity too', () => {
  const html = licenceHtml(lic({ toolName: "O'Brien <Tool>" }), '2026-06-01');
  assert.match(html, /O&#39;Brien &lt;Tool&gt;/);
  assert.doesNotMatch(html, /<Tool>/);
});

test('LC20 licence CSV formula cells neutralised, plain negative exempt', () => {
  const csv = licenceCsv([lic({ toolName: '=2+5', cost: '-500' })], '2026-06-01');
  assert.match(csv, /"'=2\+5"/);
  assert.match(csv, /"-500"/);
  assert.doesNotMatch(csv, /"'-500"/);
});
