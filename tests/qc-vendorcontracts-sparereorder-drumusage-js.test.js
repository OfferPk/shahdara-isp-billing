/**
 * qc-vendorcontracts-sparereorder-drumusage-js.test.js — Quick Collect
 * counter cash-out trio batch (20 fixes, probe 0/20 -> 20/20).
 * Pattern-fake data only; no real customer/vendor figure anywhere.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidContractDate, normalizeVendorContract, normalizeVendorContracts,
  findVendorContract, upsertVendorContract, removeVendorContract,
  updateContractRate, sharedVendorNames, buildRenewalList,
  renewalSummaryText, vendorContractsHtml, vendorContractsCsv,
} from '../vendor-contracts.js';
import {
  normalizeSpareReorder, normalizeSpareReorderList, findSpareReorder,
  upsertSpareReorder, removeSpareReorder, markSpareOrdered,
  lowSpareReorders, spareReorderCounts, spareReorderCsv,
} from '../spare-reorder.js';
import {
  validDrumUsageDate, normalizeDrumUsageList, findDrumUsage,
  removeDrumUsage, addDrumUsageFollowup, drumUsageForJob,
  drumUsageDrums, drumUsageReconciliation, drumUsageCsv,
} from '../drum-usage.js';

const ZW = '\u200b\u200c\ufeff';
const con = (o = {}) => ({
  id: 'VC-1', vendor: 'Vendor A', service: 'bandwidth',
  startDate: '2026-01-01', endDate: '2026-12-31', rate: 50000,
  rateEffectiveDate: '2026-01-01', noticeDays: 30, renewalNote: 'Call first', ...o,
});
const rule = (o = {}) => ({
  id: 'SR-1', part: 'SC Connector', minimumLevel: 10,
  reorderQuantity: 50, onHand: 25, ...o,
});
const ent = (o = {}) => ({
  id: 'DU-1', jobRef: 'J-101', drum: 'DRUM-7', quantityUsed: 30,
  quantityRemaining: 170, date: '2026-07-12', ...o,
});

test('V1 placeholder/invisible contract id/vendor refused, optional dropped, vendor canonical', () => {
  assert.equal(normalizeVendorContract(con({ id: '---' })), null);
  assert.equal(normalizeVendorContract(con({ vendor: ZW })), null);
  assert.equal(normalizeVendorContract(con({ vendor: 'N/A' })), null);
  assert.equal(normalizeVendorContract(con({ service: '---', renewalNote: ZW })).service, '');
  assert.equal(normalizeVendorContract(con({ service: '---', renewalNote: ZW })).renewalNote, '');
  assert.equal(normalizeVendorContract(con({ vendor: 'Vendor  A' })).vendor, 'Vendor A');
  assert.equal(sharedVendorNames([con({ vendor: 'Vendor  A' })], [{ vendor: 'vendor a' }, { vendor: '---' }]).length, 1);
});

test('V2 duplicate contract id case-variant once; find/remove/upsert fold', () => {
  assert.equal(normalizeVendorContracts([con(), con({ id: 'vc-1', vendor: 'Vendor B' })]).length, 1);
  assert.equal(findVendorContract([con()], 'vc-1').id, 'VC-1');
  assert.equal(removeVendorContract([con()], 'vc-1').length, 0);
  assert.equal(upsertVendorContract([con()], con({ id: 'vc-1', rate: 55000 })).length, 1);
  assert.equal(upsertVendorContract([con()], con({ id: 'vc-1', rate: 55000 }))[0].rate, 55000);
});

test('V3 rate Urdu/fullwidth digits fold, hex/scientific/bool refused', () => {
  assert.equal(normalizeVendorContract(con({ rate: '۵۰۰۰۰' })).rate, 50000);
  assert.equal(normalizeVendorContract(con({ rate: '５００００' })).rate, 50000);
  assert.equal(normalizeVendorContract(con({ rate: '0x10' })), null);
  assert.equal(normalizeVendorContract(con({ rate: '1e5' })), null);
  assert.equal(normalizeVendorContract(con({ rate: true })), null);
});

test('V4 unsafe or tiny-rounding rate refused, history and update included', () => {
  assert.equal(normalizeVendorContract(con({ rate: '99999999999999999999' })), null);
  assert.equal(normalizeVendorContract(con({ rate: 1e21 })), null);
  assert.equal(normalizeVendorContract(con({ rate: 0.001 })), null);
  assert.equal(normalizeVendorContract(con({ rateHistory: [{ rate: 1e21, from: '2025-01-01', to: null }] })).rateHistory.length, 0);
  assert.equal(updateContractRate([con()], 'VC-1', '0x10', '2026-07-01')[0].rate, 50000);
});

test('V5 notice and renewal window Urdu fold, hex/scientific refused', () => {
  assert.equal(normalizeVendorContract(con({ noticeDays: '۳۰' })).noticeDays, 30);
  assert.equal(normalizeVendorContract(con({ noticeDays: '0x1e' })), null);
  assert.equal(normalizeVendorContract(con({ noticeDays: '1e2' })), null);
  assert.equal(buildRenewalList([con({ endDate: '2026-06-20' })], { today: '2026-06-01', windowDays: '۳۰' }).length, 1);
  assert.equal(buildRenewalList([con({ endDate: '2026-06-20' })], { today: '2026-06-01', windowDays: '0x0' }).length, 1);
});

test('V6 contract date digit fold and invisible strip, impossible still refused', () => {
  assert.equal(isValidContractDate('۲۰۲۶-۱۲-۳۱'), true);
  assert.equal(normalizeVendorContract(con({ endDate: '２０２６-１２-３１' })).endDate, '2026-12-31');
  assert.equal(normalizeVendorContract(con({ startDate: `2026-${ZW}01-01` })).startDate, '2026-01-01');
  assert.equal(isValidContractDate('۲۰۲۶-۰۲-۳۰'), false);
});

test('V7 vendor CSV formula cells neutralised', () => {
  const csv = vendorContractsCsv([con({ vendor: '=cmd', renewalNote: '@sum' })]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'@sum"));
  assert.ok(!csv.includes('\n=cmd'));
});

test('V8 renewal summary/HTML forged rows never crash or count', () => {
  assert.ok(renewalSummaryText(null, null, 'x').includes('0 vendor contract'));
  assert.ok(renewalSummaryText([con()], [null, { noticeDue: true },
    { ...con(), daysRemaining: 5, noticeDueDate: null, noticeDue: true }], 30).includes('1 ending'));
  assert.ok(vendorContractsHtml([con()], [null, { vendor: 'Forged' }]).includes('No contracts ending'));
  assert.ok(vendorContractsHtml(null, null).includes('No vendor contracts yet'));
});

test('S9 placeholder/invisible rule id/part refused, part canonical one rule', () => {
  assert.equal(normalizeSpareReorder(rule({ id: '---' })), null);
  assert.equal(normalizeSpareReorder(rule({ part: ZW })), null);
  assert.equal(normalizeSpareReorder(rule({ part: 'N/A' })), null);
  assert.equal(normalizeSpareReorder(rule({ part: 'SC  Connector' })).part, 'SC Connector');
  assert.equal(upsertSpareReorder([rule()], rule({ id: 'SR-2', part: 'sc  connector' })).length, 1);
});

test('S10 duplicate rule id case-variant once; find/remove/mark fold', () => {
  assert.equal(normalizeSpareReorderList([rule(), rule({ id: 'sr-1', part: 'Other' })]).length, 1);
  assert.equal(findSpareReorder([rule()], 'sr-1').id, 'SR-1');
  assert.equal(removeSpareReorder([rule()], 'sr-1').length, 0);
  assert.equal(markSpareOrdered([rule()], 'sr-1')[0].ordered, true);
});

test('S11 whole levels strict: hex/scientific/decimal/bool/array refused', () => {
  assert.equal(normalizeSpareReorder(rule({ onHand: '0x10' })), null);
  assert.equal(normalizeSpareReorder(rule({ onHand: '1e2' })), null);
  assert.equal(normalizeSpareReorder(rule({ onHand: '5.0' })), null);
  assert.equal(normalizeSpareReorder(rule({ onHand: true })), null);
  assert.equal(normalizeSpareReorder(rule({ onHand: [5] })), null);
});

test('S12 whole levels Urdu fold, unsafe refused', () => {
  assert.equal(normalizeSpareReorder(rule({ onHand: '۲۵', minimumLevel: '۱۰' })).onHand, 25);
  assert.equal(normalizeSpareReorder(rule({ onHand: '99999999999999999999' })), null);
  assert.equal(normalizeSpareReorder(rule({ onHand: 1e21 })), null);
});

test('S13 duplicate part in a raw list deduped in normalize/counts/low', () => {
  const list = [rule({ onHand: 2 }), rule({ id: 'SR-2', part: 'sc connector', onHand: 1 })];
  assert.equal(normalizeSpareReorderList(list).length, 1);
  assert.equal(spareReorderCounts(list).rules, 1);
  assert.equal(lowSpareReorders(list).length, 1);
});

test('S14 spare CSV formula cells neutralised', () => {
  assert.ok(spareReorderCsv([rule({ part: '=cmd' })]).includes("'=cmd"));
  assert.ok(!spareReorderCsv([rule({ id: '@x' })]).includes('\n@x'));
});

test('D15 placeholder/invisible drum entry refused, drum/job canonical', () => {
  assert.equal(normalizeDrumUsageList([ent({ id: '---' }), ent({ id: 'DU-2', jobRef: ZW }), ent({ id: 'DU-3', drum: 'N/A' })]).length, 0);
  assert.equal(drumUsageDrums([ent({ drum: 'DRUM  7' }), ent({ id: 'DU-2', drum: 'drum 7' })]).length, 1);
  assert.equal(drumUsageForJob([ent({ jobRef: 'J  101' })], 'j 101').length, 1);
});

test('D16 duplicate drum id case-variant once; find/remove/followup fold', () => {
  assert.equal(normalizeDrumUsageList([ent(), ent({ id: 'du-1', quantityUsed: 99 })]).length, 1);
  assert.equal(findDrumUsage([ent()], 'du-1').id, 'DU-1');
  assert.equal(removeDrumUsage([ent()], 'du-1').length, 0);
  assert.equal(addDrumUsageFollowup([ent()], 'du-1', '2026-07-15', 'Recount')[0].followups.length, 1);
});

test('D17 quantity strict with Urdu fold and unsafe refused, issued too', () => {
  assert.equal(normalizeDrumUsageList([ent({ quantityUsed: '۳۰' })])[0].quantityUsed, 30);
  assert.equal(normalizeDrumUsageList([ent({ quantityUsed: '0x10' })]).length, 0);
  assert.equal(normalizeDrumUsageList([ent({ quantityUsed: '1e3' })]).length, 0);
  assert.equal(normalizeDrumUsageList([ent({ quantityUsed: true })]).length, 0);
  assert.equal(normalizeDrumUsageList([ent({ quantityUsed: 1e21 })]).length, 0);
  assert.equal(drumUsageReconciliation('0xc8', [ent()]), null);
  assert.equal(drumUsageReconciliation('۲۰۰',
    [ent(), ent({ id: 'DU-2', quantityUsed: 20, quantityRemaining: 150, date: '2026-07-20' })]).reconciles, true);
});

test('D18 drum date digit fold and invisible strip, impossible still refused', () => {
  assert.equal(validDrumUsageDate('۲۰۲۶-۰۷-۱۲'), true);
  assert.equal(normalizeDrumUsageList([ent({ date: '２０２６-０７-１２' })])[0].date, '2026-07-12');
  assert.equal(validDrumUsageDate(`2026-${ZW}07-12`), true);
  assert.equal(validDrumUsageDate('۲۰۲۶-۰۲-۳۰'), false);
});

test('D19 drum CSV formula cells neutralised', () => {
  const csv = drumUsageCsv([ent({ jobRef: '=cmd', drum: '@drum' })]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'@drum"));
});

test('D20 followup placeholder dropped, natural duplicate followup once', () => {
  const list = normalizeDrumUsageList([ent({
    followups: [
      { date: '2026-07-15', note: '---' },
      { date: '2026-07-15', note: 'Recount' },
      { date: '2026-07-15', note: ' recount ' },
    ],
  })]);
  assert.equal(list[0].followups.length, 1);
  const twice = addDrumUsageFollowup(
    addDrumUsageFollowup([ent()], 'DU-1', '2026-07-15', 'Recount'),
    'DU-1', '2026-07-15', 'Recount');
  assert.equal(twice[0].followups.length, 1);
});
