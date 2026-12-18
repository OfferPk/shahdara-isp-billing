import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeDate,
  normalizeExpectedLife,
  normalizeAgeingItem,
  normalizeAgeingList,
  findAgeingItem,
  recordAgeingItem,
  removeAgeingItem,
  replacementDueDate,
  isPastExpectedLife,
  ageingForItem,
  ageingText,
  ageingHtml,
  equipmentAgeingCsv,
} from '../equipment-ageing.js';
import {
  validEquipmentCycleDate,
  cleanEquipmentCycleDays,
  addEquipmentCycleDays,
  normalizeEquipmentCycleRecord,
  normalizeEquipmentCycleList,
  findEquipmentCycleRecord,
  upsertEquipmentCycleRecord,
  removeEquipmentCycleRecord,
  recordEquipmentCycleCheck,
  dueSoonEquipmentCycleItems,
  equipmentCycleDueHtml,
  equipmentCycleCsv,
} from '../equipment-cycle.js';
import {
  validPurchaseApprovalDay,
  foldPurchaseApprovalStatus,
  normalizePurchaseApproval,
  normalizePurchaseApprovalList,
  findPurchaseApproval,
  recordPurchaseApproval,
  removePurchaseApproval,
  purchaseApprovalsForItem,
  purchaseApprovalItems,
  purchaseApprovalsForApprover,
  purchaseApprovalApprovers,
  purchaseApprovalTotalApproved,
  purchaseApprovalTotalAmount,
  purchaseApprovalEntryText,
  purchaseApprovalCsv,
} from '../equipment-purchase-approval.js';

const ageing = (over = {}) => ({
  id: 'EA-1', item: 'Spare router', purchaseDate: '2022-03-10',
  expectedLifeYears: 5, conditionNote: 'Working fine.', reserveNote: 'Set aside.',
  ...over,
});
const cycle = (over = {}) => ({
  id: 'EQ-1', item: 'Optical power meter', lastCheck: '2026-10-01',
  cycleDays: 90, note: 'Field kit A', ...over,
});
const approval = (over = {}) => ({
  id: 'PA-1', item: 'Fibre splicer', reason: 'Old splicer keeps failing',
  amount: 180000, approver: 'Owner', date: '2026-11-02', status: 'approved',
  ...over,
});

// --- equipment-ageing.js ---

test('1 ageing: Urdu-digit purchase/today dates read as ASCII, year 0000 refused', () => {
  assert.equal(normalizeDate('۲۰۲۲-۰۳-۱۰'), '2022-03-10');
  assert.equal(normalizeAgeingItem(ageing({ purchaseDate: '٢٠٢٢-٠٣-١٠' })).purchaseDate, '2022-03-10');
  assert.equal(replacementDueDate(ageing({ purchaseDate: '۲۰۲۲-۰۳-۱۰' })), '2027-03-10');
  assert.equal(isPastExpectedLife(ageing(), '۲۰۲۷-۰۳-۱۱'), true);
  assert.equal(normalizeDate('0000-01-01'), null);
});

test('2 ageing: expected life Urdu/plain decimal only, hex/exp/float-string/huge refused', () => {
  assert.equal(normalizeExpectedLife('۵'), 5);
  assert.equal(normalizeExpectedLife('0x5'), null);
  assert.equal(normalizeExpectedLife('1e1'), null);
  assert.equal(normalizeExpectedLife('5.0'), null);
  assert.equal(normalizeExpectedLife(true), null);
  assert.equal(normalizeExpectedLife(99999), null);
  assert.equal(normalizeAgeingItem(ageing({ expectedLifeYears: '0x5' })), null);
  assert.equal(normalizeAgeingItem(ageing({ expectedLifeYears: '۵' })).expectedLifeYears, 5);
});

test('3 ageing: numeric id preserved (0 real, bool refused), duplicate id case-variant refused, find/remove fold', () => {
  assert.equal(normalizeAgeingItem(ageing({ id: 0 })).id, 0);
  assert.equal(normalizeAgeingItem(ageing({ id: true })), null);
  const list = normalizeAgeingList([ageing(), ageing({ id: 'ea-1', item: 'Other box' })]);
  assert.equal(list.length, 1);
  assert.equal(recordAgeingItem([ageing()], ageing({ id: 'EA-1 '.toLowerCase() })).length, 1);
  assert.equal(findAgeingItem([ageing()], 'ea-1').item, 'Spare router');
  assert.equal(findAgeingItem([ageing({ id: 0 })], '0').id, 0);
  assert.equal(removeAgeingItem([ageing()], 'eA-1').length, 0);
});

test('4 ageing: CSV formula neutralised, no raw CR, HTML single quote escaped', () => {
  const csv = equipmentAgeingCsv([ageing({ item: '=HYPERLINK("x")', conditionNote: 'a\rb' })], '2026-01-01');
  assert.ok(csv.includes(`"'=HYPERLINK`));
  assert.equal(csv.includes('\r'), false);
  const html = ageingHtml(ageing({ conditionNote: "it's <b>fine</b>" }), '2026-01-01');
  assert.ok(html.includes('it&#39;s'));
  assert.equal(html.includes('<b>fine</b>'), false);
});

test('5 ageing: item/notes newline and bidi cannot forge lines, ZWSP-only item and array raw refused', () => {
  const clean = normalizeAgeingItem(ageing({ conditionNote: 'ok\nPAST EXPECTED LIFE — plan replacement.‮' }));
  assert.equal(clean.conditionNote.includes('\n'), false);
  assert.equal(clean.conditionNote.includes('‮'), false);
  const out = ageingText(ageing({ item: 'Router\nPAST EXPECTED LIFE' }), '2026-01-01');
  assert.equal(out.split('\n').filter((l) => l.startsWith('PAST EXPECTED LIFE')).length, 0);
  assert.equal(normalizeAgeingItem(ageing({ item: '​' })), null);
  assert.equal(normalizeAgeingItem(Object.assign([], ageing())), null);
});

test('6 ageing: item filter folds case, spacing and ZWSP', () => {
  const list = [ageing({ item: 'Spare  router' }), ageing({ id: 'EA-2', item: 'New switch' })];
  assert.deepEqual(ageingForItem(list, 'spare router').map((e) => e.id), ['EA-1']);
  assert.deepEqual(ageingForItem(list, 'SPARE​ ROUTER').map((e) => e.id), ['EA-1']);
});

// --- equipment-cycle.js ---

test('7 cycle: Urdu-digit last-check/check/reference dates read as ASCII, trimmed, year 0000 refused', () => {
  assert.equal(validEquipmentCycleDate('۲۰۲۶-۱۰-۰۱'), '2026-10-01');
  assert.equal(validEquipmentCycleDate(' 2026-10-01 '), '2026-10-01');
  assert.equal(validEquipmentCycleDate('0000-01-01'), null);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ lastCheck: '۲۰۲۶-۱۰-۰۱' })).nextDue, '2026-12-30');
  const checked = recordEquipmentCycleCheck([cycle()], 'EQ-1', '۲۰۲۶-۱۲-۳۰');
  assert.equal(checked[0].lastCheck, '2026-12-30');
  assert.equal(checked[0].nextDue, '2027-03-30');
});

test('8 cycle: cycle days/window Urdu digits, huge capped, cleaned window printed', () => {
  assert.equal(cleanEquipmentCycleDays('۹۰'), 90);
  assert.equal(cleanEquipmentCycleDays(999999999), null);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ cycleDays: 999999999 })), null);
  assert.equal(dueSoonEquipmentCycleItems([cycle()], '2026-12-01', '۹۰').length, 1);
  const html = equipmentCycleDueHtml([cycle()], '2026-12-01', '030');
  assert.ok(html.includes('due within 30 days'));
});

test('9 cycle: add-days refuses bad date, bool, hex and Infinity instead of a NaN date', () => {
  assert.equal(addEquipmentCycleDays('bad', 5), null);
  assert.equal(addEquipmentCycleDays('2026-02-30', 5), null);
  assert.equal(addEquipmentCycleDays('2026-01-01', true), null);
  assert.equal(addEquipmentCycleDays('2026-01-01', '0x5'), null);
  assert.equal(addEquipmentCycleDays('2026-01-01', Infinity), null);
  assert.equal(addEquipmentCycleDays('۲۰۲۶-۰۱-۰۱', '۵'), '2026-01-06');
  assert.equal(addEquipmentCycleDays('2026-01-01', 0), '2026-01-01');
});

test('10 cycle: numeric id preserved (0 real, bool refused), duplicate id case-variant refused, find/remove/check fold', () => {
  assert.equal(normalizeEquipmentCycleRecord(cycle({ id: 0 })).id, 0);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ id: false })), null);
  assert.equal(normalizeEquipmentCycleList([cycle(), cycle({ id: 'eq-1', item: 'Other meter' })]).length, 1);
  assert.equal(findEquipmentCycleRecord([cycle()], 'eq-1').item, 'Optical power meter');
  assert.equal(removeEquipmentCycleRecord([cycle()], 'EQ-1'.toLowerCase()).length, 0);
  assert.equal(recordEquipmentCycleCheck([cycle()], 'eq-1', '2026-12-30')[0].lastCheck, '2026-12-30');
});

test('11 cycle: one record per item folds spacing and ZWSP variants', () => {
  const list = upsertEquipmentCycleRecord([], cycle());
  assert.equal(upsertEquipmentCycleRecord(list, cycle({ id: 'EQ-2', item: 'Optical  power meter' })).length, 1);
  assert.equal(upsertEquipmentCycleRecord(list, cycle({ id: 'EQ-2', item: 'Optical​ power meter' })).length, 1);
  assert.equal(upsertEquipmentCycleRecord(list, cycle({ id: 'EQ-2', item: 'OTDR tester' })).length, 2);
});

test('12 cycle: CSV formula neutralised and no raw CR survives', () => {
  const csv = equipmentCycleCsv([cycle({ item: '=cmd', note: 'a\rb' })]);
  assert.ok(csv.includes(`'=cmd`));
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n')[0], 'id,item,lastCheck,cycleDays,nextDue,note');
});

test('13 cycle: HTML single quote escaped, item/note newline and bidi stripped', () => {
  const html = equipmentCycleDueHtml([cycle({ note: "it's\nfine‮" })], '2027-01-15', 30);
  assert.ok(html.includes('it&#39;s'));
  assert.equal(html.includes('‮'), false);
  assert.equal(normalizeEquipmentCycleRecord(cycle({ item: 'Meter\nForged' })).item, 'Meter Forged');
  assert.equal(normalizeEquipmentCycleRecord(cycle({ item: '​' })), null);
});

// --- equipment-purchase-approval.js ---

test('14 approval: Urdu-digit date and amount, grouped amount read plainly', () => {
  const clean = normalizePurchaseApproval(approval({ date: '۲۰۲۶-۱۱-۰۲', amount: '۱۸۰۰۰۰' }));
  assert.equal(clean.date, '2026-11-02');
  assert.equal(clean.amount, 180000);
  assert.equal(normalizePurchaseApproval(approval({ amount: '180,000' })).amount, 180000);
  assert.equal(normalizePurchaseApproval(approval({ amount: '1,80,000' })).amount, 180000);
  assert.equal(validPurchaseApprovalDay('0000-01-01'), false);
});

test('15 approval: amount guards — bool/hex/exp/unsafe-huge refused', () => {
  assert.equal(normalizePurchaseApproval(approval({ amount: true })), null);
  assert.equal(normalizePurchaseApproval(approval({ amount: '0x10' })), null);
  assert.equal(normalizePurchaseApproval(approval({ amount: '1e5' })), null);
  assert.equal(normalizePurchaseApproval(approval({ amount: '99999999999999999999' })), null);
  assert.equal(normalizePurchaseApproval(approval({ amount: 1e21 })), null);
  assert.equal(normalizePurchaseApproval(approval({ amount: Infinity })), null);
});

test('16 approval: duplicate id case-variant never double-counts, numeric id preserved, find/remove fold', () => {
  const list = [approval(), approval({ id: 'pa-1' })];
  assert.equal(normalizePurchaseApprovalList(list).length, 1);
  assert.equal(purchaseApprovalTotalApproved(list), 180000);
  assert.equal(recordPurchaseApproval([approval()], approval({ id: 'PA-1'.toLowerCase() })).length, 1);
  assert.equal(normalizePurchaseApproval(approval({ id: 0 })).id, 0);
  assert.equal(normalizePurchaseApproval(approval({ id: true })), null);
  assert.equal(findPurchaseApproval([approval()], 'pa-1').item, 'Fibre splicer');
  assert.equal(removePurchaseApproval([approval()], 'pA-1').length, 0);
});

test('17 approval: cancelled/archived/void status is excluded, never pending in totals', () => {
  for (const status of ['cancelled', 'canceled', 'archived', 'void', 'withdrawn', 'Cancelled.']) {
    assert.equal(normalizePurchaseApproval(approval({ status })), null, status);
  }
  assert.equal(purchaseApprovalTotalAmount([approval(), approval({ id: 'PA-2', status: 'cancelled' })]), 180000);
  assert.equal(foldPurchaseApprovalStatus('cancelled'), 'cancelled');
});

test('18 approval: status folds numeric, Urdu-digit and punctuated spellings', () => {
  assert.equal(foldPurchaseApprovalStatus(1), 'approved');
  assert.equal(foldPurchaseApprovalStatus('۱'), 'approved');
  assert.equal(foldPurchaseApprovalStatus('Approved.'), 'approved');
  assert.equal(foldPurchaseApprovalStatus('2'), 'declined');
  assert.equal(normalizePurchaseApproval(approval({ status: 1 })).status, 'approved');
});

test('19 approval: item/approver identity folds spacing and ZWSP', () => {
  const list = [approval({ item: 'Fibre  splicer' }), approval({ id: 'PA-2', approver: 'Owner  Sahib' })];
  assert.equal(purchaseApprovalsForItem(list, 'fibre splicer').length, 2);
  assert.deepEqual(purchaseApprovalItems([approval(), approval({ id: 'PA-2', item: 'Fibre  splicer' })]), ['Fibre splicer']);
  assert.equal(purchaseApprovalsForApprover(list, 'owner sahib').length, 1);
  assert.deepEqual(purchaseApprovalApprovers([approval({ approver: 'Owner Sahib' }), approval({ id: 'PA-2', approver: 'owner  sahib' })]), ['Owner Sahib']);
});

test('20 approval: CSV formula neutralised, no raw CR, entry text cannot forge lines', () => {
  const csv = purchaseApprovalCsv([approval({ reason: '=HYPERLINK("x")\rforged' })]);
  assert.ok(csv.includes(`"'=HYPERLINK`));
  assert.equal(csv.includes('\r'), false);
  const out = purchaseApprovalEntryText(approval({ reason: 'ok\nStatus: approved.‮' }));
  assert.equal(out.split('\n').length, 1);
  assert.equal(out.includes('‮'), false);
  assert.equal(normalizePurchaseApproval(approval({ item: '​' })), null);
});
