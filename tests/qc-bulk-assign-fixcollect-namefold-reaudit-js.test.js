import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBatch, findDuplicate, addEntry, batchTotals, commitBatch,
  searchCustomersForBatch, parseBulkAmount, validBulkDateKey,
  canonicalBulkMethod, methodOptionsHtml, bulkMohallaPillsHtml,
  bulkShortDate, bulkSettingsSummaryText, reviewItemHtml
} from '../bulk-collect.js';
import {
  normalizeAssignment, normalizeAssignmentList, removeAssignment,
  collectorForMohalla, assignedMohallasForCollector, collectorsList,
  itemMohalla, filterForCollector, collectorPreview
} from '../collector-assignments.js';
import {
  isOpenComplaintStatus, isFaultComplaint, isFaultTicket,
  buildFaultSuppressedCustomerIds, fixCollectDuePkr, fixCollectBadgeHtml
} from '../fix-and-collect-bridge.js';

// QC bulk-collect / collector-assignments / fix-and-collect re-audit:
// customer & collector NAME identity — fold/tatweel/bidi/placeholder
// respellings are one identity, placeholders are nobody, gone/damaged
// rows never act. Pattern-fake dummy data only.
const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
const state = { customers: [
  { id: '5', customerNumber: 5, name: 'Fake Five', phone: '03000000005', area: 'Fake Area',
    bills: [{ month: today.slice(0, 7), dueAmount: 2000, payments: [{ date: today, amount: 500, method: 'Cash' }] }] },
  { id: '7', customerNumber: 7, name: 'Fake Seven', phone: '03000000007', area: 'Fake Area', bills: [] }
] };

// ---- bulk-collect (10) ----
test('1 bulk: fullwidth/Urdu-digit customer id is the same duplicate, inBatch folds', () => {
  const b = addEntry(createBatch(today), { customers: [] }, { customerId: '5', amount: 100, method: 'Cash' }).batch;
  assert.equal(addEntry(b, { customers: [] }, { customerId: '５', amount: 100, method: 'Cash' }).added, null);
  assert.equal(addEntry(b, { customers: [] }, { customerId: '۵', amount: 100, method: 'Cash' }).added, null);
  assert.equal(findDuplicate(createBatch(today), state, '５').kind, 'recorded');
  const s10 = { customers: [{ id: '5', customerNumber: 5, name: 'Fake Five', phone: '03000000005', area: 'Fake Area',
    bills: [{ month: today.slice(0, 7), dueAmount: 2000, payments: [] }] }] };
  const r = searchCustomersForBatch(s10, { date: today, entries: [{ id: 'e1', customerId: '５', amount: 100 }], history: [] }, 'Fake');
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].inBatch, true);
});

test('2 bulk: placeholder customer id refused, placeholder name/note/area blank', () => {
  assert.throws(() => addEntry(createBatch(today), state, { customerId: 'N/A', amount: 100, method: 'Cash' }), /Choose a customer/);
  const e = addEntry(createBatch(today), { customers: [] },
    { customerId: '7', amount: 100, method: 'Cash', name: 'unknown', note: '—', area: 'null' }).added;
  assert.deepEqual([e.name, e.note, e.area], ['', '', '']);
});

test('3 bulk: name bidi/tatweel/fullwidth cleaned in entry and review HTML', () => {
  const e = addEntry(createBatch(today), { customers: [] },
    { customerId: '7', amount: 100, method: 'Cash', name: 'Ｆａｋｅ\u202e Sev\u0640en' }).added;
  assert.equal(e.name, 'Fake Seven');
  const html = reviewItemHtml({ id: 'e1', name: 'Fake\u202e Sev\u0640en', method: 'Cash', amount: 100, customerNumber: 7 });
  assert.ok(!html.includes('\u202e') && !html.includes('\u0640'));
});

test('4 bulk: method fullwidth/bidi/tatweel canonical, selected mark folds', () => {
  assert.equal(canonicalBulkMethod('Ｃａｓｈ'), 'Cash');
  assert.equal(canonicalBulkMethod('Jazz\u0640Cash'), 'JazzCash');
  assert.equal(canonicalBulkMethod('Cash\u200b'), 'Cash');
  assert.ok(methodOptionsHtml('Ｃａｓｈ').includes('value="Cash" selected'));
});

test('5 bulk: amount fullwidth/Arabic-thousands parse, malformed grouping refused', () => {
  assert.equal(parseBulkAmount('５００'), 500);
  assert.equal(parseBulkAmount('۱٬۵۰۰'), 1500);
  assert.equal(parseBulkAmount('1,00,000'), 100000);
  assert.ok(Number.isNaN(parseBulkAmount('1,00,0')));
});

test('6 bulk: date digit-fold, year-0000 refused, summary placeholder note', () => {
  assert.equal(validBulkDateKey('２０２６-１２-２０'), '2026-12-20');
  assert.equal(validBulkDateKey('۲۰۲۶-۱۲-۲۰'), '2026-12-20');
  assert.equal(validBulkDateKey('0000-01-01'), '');
  assert.equal(createBatch('0000-01-01').date, today);
  assert.equal(bulkShortDate('２０２６-１２-２０'), '12/20/2026');
  assert.ok(bulkSettingsSummaryText({ date: today, method: 'Ｃａｓｈ', note: 'N/A' }).includes('Collector'));
  assert.ok(bulkSettingsSummaryText({ date: today, method: 'Cash', note: 'ســعد' }).includes('سعد'));
});

test('7 bulk: recorded duplicate date-folds; voided payment never blocks', () => {
  const fwDate = today.replace(/\d/g, d => '０１２３４５６７８９'[d]);
  const s1 = { customers: [{ id: '5', bills: [{ month: '2026-12', payments: [{ date: fwDate, amount: '５００' }] }] }] };
  const s2 = { customers: [{ id: '5', bills: [{ month: '2026-12', payments: [{ date: today, amount: 500, voided: 'true' }] }] }] };
  assert.equal(findDuplicate(createBatch(today), s1, '5').kind, 'recorded');
  assert.equal(findDuplicate(createBatch(today), s2, '5'), null);
});

test("8 bulk: commit 'false'-string confirmation and respelled duplicate blocked", () => {
  const line = { id: 'e1', customerId: '5', name: 'Fake', amount: 100, method: 'Cash' };
  const spy = (s) => ({ nextState: s, receipt: {} });
  assert.throws(() => commitBatch(state, { date: today, entries: [line, { ...line, id: 'e2', confirmedDuplicate: 'false' }] }, spy), /already in this batch/);
  assert.throws(() => commitBatch(state, { date: today, entries: [line, { ...line, id: 'e2', customerId: '５' }] }, spy), /already in this batch/);
});

test('9 bulk: totals method-fold, negative/absurd/damaged lines excluded', () => {
  const bad = {};
  Object.defineProperty(bad, 'amount', { get() { throw new Error('x'); } });
  const t = batchTotals({ entries: [
    { amount: 1000, method: 'Ｃａｓｈ' }, { amount: -500, method: 'Cash' },
    { amount: 999999999, method: 'Cash' }, bad
  ] });
  assert.equal(t.total, 1000);
  assert.deepEqual(t.byMethod, { Cash: 1000 });
  const fields = { customerId: '7', amount: 100, method: 'Cash' };
  Object.defineProperty(fields, 'name', { get() { throw new Error('x'); } });
  assert.equal(addEntry(createBatch(today), { customers: [] }, fields).added.name, '');
});

test('10 bulk: month/customerNumber fold, mohalla pills fold/dedupe/placeholder', () => {
  const e = addEntry(createBatch(today), { customers: [] },
    { customerId: '7', amount: 100, method: 'Cash', month: '２０２６-１２', customerNumber: '۱۲' }).added;
  assert.equal(e.month, '2026-12');
  assert.equal(e.customerNumber, 12);
  const html = bulkMohallaPillsHtml({ totalCount: '۵', rows: [
    { key: 'BANII', mohalla: 'BANII', count: '۳' },
    { key: 'BAN\u0640II', mohalla: 'BANII', count: 2 },
    { key: 'unknown', mohalla: 'unknown', count: 4 }
  ] }, 'BAN\u0640II');
  assert.equal((html.match(/data-bulk-mohalla=/g) || []).length, 2);
  assert.ok(html.includes('qc-count-badge">5'));
  assert.ok(html.includes('is-active'));
});

// ---- collector-assignments (5) ----
test('11 assignments: tatweel collector/mohalla is one identity', () => {
  const list = [{ id: 'A1', mohalla: 'BAN\u0640II', collector: 'ســعد' }];
  assert.equal(collectorForMohalla(list, 'bani'), 'سعد');
  assert.deepEqual(assignedMohallasForCollector(list, 'سعد'), ['BANII']);
  assert.equal(collectorsList([...list, { id: 'A2', mohalla: 'KISHTII', collector: 'سعد' }]).length, 1);
});

test('12 assignments: placeholder collector/mohalla/id refused, item fallback', () => {
  assert.equal(normalizeAssignment({ id: 'A1', mohalla: 'BANII', collector: 'N/A' }), null);
  assert.equal(normalizeAssignment({ id: 'A1', mohalla: 'unknown', collector: 'Saad' }), null);
  assert.equal(normalizeAssignment({ id: '-', mohalla: 'BANII', collector: 'Saad' }), null);
  assert.equal(itemMohalla({ mohalla: 'N/A', area: 'BANII' }), 'BANII');
});

test('13 assignments: Urdu/fullwidth id canonical dedupe and remove', () => {
  const list = normalizeAssignmentList([
    { id: '۱۲', mohalla: 'BANII', collector: 'Saad' },
    { id: '12', mohalla: 'KISHTII', collector: 'Bilal' }
  ]);
  assert.equal(list.length, 1);
  assert.equal(removeAssignment([{ id: '12', mohalla: 'BANII', collector: 'Saad' }], '۱۲').length, 0);
});

test('14 assignments: gone flag spellings and throwing getters dropped, never crash', () => {
  assert.equal(normalizeAssignmentList([
    { id: 'A1', mohalla: 'BANII', collector: 'Saad', archived: 'true' },
    { id: 'A2', mohalla: 'KISHTII', collector: 'Bilal', deleted: 1 },
    { id: 'A3', mohalla: 'GANGALL', collector: 'Saad', status: 'archived' }
  ]).length, 0);
  const bad = { id: 'A9', mohalla: 'BANII' };
  Object.defineProperty(bad, 'collector', { get() { throw new Error('x'); } });
  assert.equal(normalizeAssignment(bad), null);
  assert.equal(normalizeAssignmentList([bad, { id: 'A1', mohalla: 'BANII', collector: 'Saad' }]).length, 1);
});

test('15 assignments: placeholder collector sees nothing; tatweel item matches', () => {
  const list = [{ id: 'A1', mohalla: 'BANII', collector: 'Saad' }];
  const items = [{ id: 'c1', mohalla: 'BAN\u0640II' }, { id: 'c2', mohalla: 'KISHTII' }];
  assert.equal(filterForCollector(items, 'N/A', list).length, 0);
  assert.deepEqual(filterForCollector(items, 'Saad', list).map(i => i.id), ['c1']);
  assert.equal(collectorPreview(list, 'unknown', items).filteredCount, 0);
  assert.equal(filterForCollector(items, '', list).length, 2); // blank = owner view, unchanged
});

// ---- fix-and-collect-bridge (5) ----
test('16 fix-collect: id fold suppresses canonical, placeholder/area-outage disguise refused', () => {
  assert.equal(isFaultComplaint({ status: 'Open', customerId: '５', issueCategory: 'Fiber cut' }), true);
  assert.ok(buildFaultSuppressedCustomerIds([{ status: 'Open', customerId: '５', issueCategory: 'Fiber cut' }], []).has('5'));
  assert.equal(isFaultComplaint({ status: 'Open', customerId: 'N/A', issueCategory: 'Fiber cut' }), false);
  assert.equal(isFaultComplaint({ status: 'Open', customerId: 'ＡＲＥＡ＿ＯＵＴＡＧＥ', issueCategory: 'Fiber cut' }), false);
});

test('17 fix-collect: status/category label fullwidth/bidi/tatweel folds', () => {
  assert.equal(isOpenComplaintStatus('Ｏｐｅｎ'), true);
  assert.equal(isOpenComplaintStatus('In\u200b Progress'), true);
  assert.equal(isFaultComplaint({ status: 'Open', customerId: '5', issueCategory: 'Fiber\u0640 cut' }), true);
});

test('18 fix-collect: gone complaint/ticket and throwing getters never suppress', () => {
  assert.equal(isFaultComplaint({ status: 'Open', customerId: '5', issueCategory: 'Fiber cut', deleted: 'true' }), false);
  assert.equal(isFaultTicket({ status: 'Open', customerId: '5', faultPreset: 'Fiber Cut / Splice Loss', archived: 1 }), false);
  const bad = { status: 'Open', issueCategory: 'Fiber cut' };
  Object.defineProperty(bad, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(isFaultComplaint(bad), false);
  assert.equal(buildFaultSuppressedCustomerIds([bad], []).size, 0);
});

test('19 fix-collect: due month-fold dedupe, free-flag spelling, id fold lookup', () => {
  const st = { customers: [{ id: '5', bills: [
    { month: '2026-12', dueAmount: 1000, payments: [] },
    { month: '２０２６-１２', dueAmount: 1000, payments: [] }
  ] }] };
  assert.equal(fixCollectDuePkr(st, '５'), 1000);
  const free = { customers: [{ id: '5', isFreeConnection: 'true', bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }] }] };
  assert.equal(fixCollectDuePkr(free, '5'), 0);
});

test('20 fix-collect: badge amount digit-folds, absurd due never badges', () => {
  assert.ok(fixCollectBadgeHtml('５００').includes('500'));
  assert.equal(fixCollectBadgeHtml(999999999), '');
});
