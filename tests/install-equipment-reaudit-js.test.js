import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeAgeingItem,
  normalizeAgeingList,
  findAgeingItem,
  isPastExpectedLife,
  ageingForItem,
  ageingSummaryText,
  equipmentAgeingCsv,
} from '../equipment-ageing.js';
import {
  validEquipmentCycleDate,
  cleanEquipmentCycleDays,
  normalizeEquipmentCycleRecord,
  normalizeEquipmentCycleList,
  findEquipmentCycleRecord,
  recordEquipmentCycleCheck,
  equipmentCycleDueHtml,
} from '../equipment-cycle.js';
import {
  foldPurchaseApprovalStatus,
  normalizePurchaseApproval,
  normalizePurchaseApprovalList,
  findPurchaseApproval,
  purchaseApprovalsSorted,
  purchaseApprovalItems,
  purchaseApprovalTotalApproved,
} from '../equipment-purchase-approval.js';

const ageing = (o = {}) => ({ id: 'EA-1', item: 'Spare router', purchaseDate: '2024-01-15', expectedLifeYears: 3, conditionNote: 'ok', reserveNote: 'plan', ...o });
const cycle = (o = {}) => ({ id: 'EQ-1', item: 'Optical meter', lastCheck: '2026-10-01', cycleDays: 90, note: 'ok', ...o });
const appr = (o = {}) => ({ id: 'PA-1', item: 'Fibre splicer', reason: 'Old one weak', amount: 180000, approver: 'Owner', date: '2026-11-02', status: 'approved', ...o });

// --- equipment-ageing.js (re-audit) ---

test('1 ageing: replacement due beyond year 9999 is refused, never read as past life', () => {
  assert.equal(normalizeAgeingItem(ageing({ purchaseDate: '9990-01-01', expectedLifeYears: 20 })), null);
  assert.equal(isPastExpectedLife(ageing({ purchaseDate: '9990-01-01', expectedLifeYears: 20 }), '2026-01-01'), false);
});

test('2 ageing: summary with an invalid today never claims none past expected life', () => {
  const summary = ageingSummaryText([ageing()], 'garbage');
  assert.equal(summary.includes('none past'), false);
  assert.ok(summary.includes('real date'));
});

test('3 ageing: CSV past-life column reads unknown when today is invalid, not no', () => {
  assert.ok(equipmentAgeingCsv([ageing()], 'garbage').includes('"unknown"'));
  assert.ok(equipmentAgeingCsv([ageing()], '2026-01-01').includes('"no"'));
});

test('4 ageing: placeholder item refused, placeholder notes cleared', () => {
  assert.equal(normalizeAgeingItem(ageing({ item: 'N/A' })), null);
  assert.equal(normalizeAgeingItem(ageing({ item: 'unknown' })), null);
  const clean = normalizeAgeingItem(ageing({ conditionNote: 'TBD', reserveNote: '-' }));
  assert.equal(clean.conditionNote, '');
  assert.equal(clean.reserveNote, '');
});

test('5 ageing: fullwidth digits fold in purchase date, expected life and id lookup', () => {
  const clean = normalizeAgeingItem(ageing({ id: 'EA-１', purchaseDate: '２０２４-０１-１５', expectedLifeYears: '３' }));
  assert.equal(clean.purchaseDate, '2024-01-15');
  assert.equal(clean.expectedLifeYears, 3);
  assert.notEqual(findAgeingItem([ageing()], 'EA-１'), null);
});

test('6 ageing: text is NFC-normalised and control/BOM/word-joiner characters are stripped', () => {
  assert.equal(normalizeAgeingItem(ageing({ item: 'Cafe\u0301 meter\ufeff\u2060\u0007' })).item, 'Caf\u00e9 meter');
  assert.equal(ageingForItem([ageing({ item: 'Cafe\u0301 meter' })], 'caf\u00e9').length, 1);
});

test('7 ageing: leading-zero numeric id is one record; float/unsafe numeric id refused, 0 kept', () => {
  assert.equal(normalizeAgeingList([ageing({ id: '01' }), ageing({ id: 1 }), ageing({ id: '001' })]).length, 1);
  assert.equal(normalizeAgeingItem(ageing({ id: 1.5 })), null);
  assert.equal(normalizeAgeingItem(ageing({ id: 9007199254740992 })), null);
  assert.equal(normalizeAgeingItem(ageing({ id: 0 })).id, 0);
});

// --- equipment-cycle.js (re-audit) ---

test('8 cycle: damaged stored list keeps one record per item, Urdu-digit variant included', () => {
  const list = [cycle(), cycle({ id: 'EQ-2', item: ' optical  meter ' }), cycle({ id: 'EQ-3', item: 'Meter 2' }), cycle({ id: 'EQ-4', item: 'Meter \u06f2' })];
  assert.equal(normalizeEquipmentCycleList(list).length, 2);
});

test('9 cycle: a check whose next due overflows year 9999 is refused unchanged', () => {
  const out = recordEquipmentCycleCheck([cycle({ lastCheck: '9999-01-01', cycleDays: 30 })], 'EQ-1', '9999-12-15');
  assert.equal(out.length, 1);
  assert.equal(out[0].lastCheck, '9999-01-01');
  assert.equal(out[0].nextDue, '9999-01-31');
});

test('10 cycle: due HTML with an invalid window never prints null days', () => {
  const html = equipmentCycleDueHtml([cycle()], '2026-12-01', 'abc');
  assert.equal(html.includes('null'), false);
  assert.ok(html.includes('real'));
});

test('11 cycle: placeholder item refused, placeholder note cleared', () => {
  assert.equal(normalizeEquipmentCycleRecord(cycle({ item: 'unknown' })), null);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ note: 'N/A' })).note, '');
});

test('12 cycle: fullwidth digits fold in date, cycle days and id lookup', () => {
  assert.equal(validEquipmentCycleDate('２０２６-１０-０１'), '2026-10-01');
  assert.equal(cleanEquipmentCycleDays('９０'), 90);
  assert.notEqual(findEquipmentCycleRecord([cycle()], 'EQ-１'), null);
});

test('13 cycle: text is NFC-normalised and control/BOM/word-joiner characters are stripped', () => {
  assert.equal(normalizeEquipmentCycleRecord(cycle({ item: 'Cafe\u0301 meter\ufeff\u2060\u0007' })).item, 'Caf\u00e9 meter');
});

test('14 cycle: leading-zero numeric id is one record; float/unsafe numeric id refused', () => {
  assert.equal(normalizeEquipmentCycleList([cycle({ id: '01' }), cycle({ id: 1, item: 'Other meter' })]).length, 1);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ id: 1.5 })), null);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ id: 9007199254740992 })), null);
});

// --- equipment-purchase-approval.js (re-audit) ---

test('15 approval: punctuated and negated status spellings fold, cancelled never pending', () => {
  assert.equal(normalizePurchaseApproval(appr({ status: 'cancelled!' })), null);
  assert.equal(foldPurchaseApprovalStatus('approved!'), 'approved');
  assert.equal(foldPurchaseApprovalStatus('not approved'), 'declined');
  assert.equal(foldPurchaseApprovalStatus('not-approved'), 'declined');
});

test('16 approval: placeholder item, reason or approver refused', () => {
  assert.equal(normalizePurchaseApproval(appr({ item: 'N/A' })), null);
  assert.equal(normalizePurchaseApproval(appr({ reason: 'unknown' })), null);
  assert.equal(normalizePurchaseApproval(appr({ approver: 'TBD' })), null);
});

test('17 approval: fullwidth digits fold in date, amount, status and id lookup', () => {
  const clean = normalizePurchaseApproval(appr({ date: '２０２６-１１-０２', amount: '１８００００', status: '１' }));
  assert.equal(clean.date, '2026-11-02');
  assert.equal(clean.amount, 180000);
  assert.equal(clean.status, 'approved');
  assert.notEqual(findPurchaseApproval([appr()], 'PA-１'), null);
});

test('18 approval: text is NFC-normalised, controls stripped, item list dedupes spellings', () => {
  assert.equal(normalizePurchaseApproval(appr({ item: 'Cafe\u0301 splicer\ufeff\u2060\u0007' })).item, 'Caf\u00e9 splicer');
  assert.equal(purchaseApprovalItems([appr({ item: 'Cafe\u0301 splicer' }), appr({ id: 'PA-2', item: 'Caf\u00e9 splicer' })]).length, 1);
});

test('19 approval: leading-zero numeric id is one record; float/unsafe numeric id refused', () => {
  assert.equal(normalizePurchaseApprovalList([appr({ id: '01' }), appr({ id: 1 })]).length, 1);
  assert.equal(normalizePurchaseApproval(appr({ id: 1.5 })), null);
  assert.equal(normalizePurchaseApproval(appr({ id: 9007199254740992 })), null);
});

test('20 approval: item and id sorting is natural, Meter 2 before Meter 10', () => {
  assert.deepEqual(
    purchaseApprovalItems([appr({ item: 'Meter 10' }), appr({ id: 'PA-2', item: 'Meter 2' })]),
    ['Meter 2', 'Meter 10'],
  );
  assert.deepEqual(
    purchaseApprovalsSorted([appr({ id: 'PA-10' }), appr({ id: 'PA-2', reason: 'Other reason' })]).map((a) => a.id),
    ['PA-2', 'PA-10'],
  );
});
