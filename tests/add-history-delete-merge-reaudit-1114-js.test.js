// Slot 4 history-purge + delete-clean-check + record-merge-note
// re-audit batch (20 counted fixes + 5 proactive pins).
// Pattern-fake data only. Purge/delete/merge stay advisory or
// explicit-confirmation flows: nothing here deletes, purges or
// merges by itself, and a damaged money read is never "clean".
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../customer-history-purge.js';
import * as D from '../customer-delete-clean-check.js';
import * as M from '../customer-record-merge-note.js';

const WADA = 'shahdara_wada_records_v1';
const DISPUTE = 'shahdara_dispute_cases_v1';
const NOTES = 'shahdara_field_route_notes';
const OUTCOMES = 'shahdara_field_route_outcomes';
const fig = { duesCents: 0, baqayaOutstandingCents: 0 };
const merge = {
  id: 'MN-1', survivingRecord: 'CUST-1', mergedAwayRecord: 'CUST-2',
  operator: 'Pattern Operator', approver: 'Pattern Approver',
  mergeDate: '2026-12-21', mergedDues: 3000,
};

test('1 zero id never purges', () => {
  for (const id of ['0', '00', 0]) {
    const stores = { [WADA]: [{ customer: '0' }, { customer: 'CUST-1' }] };
    const result = P.purgeCustomerHistoryStores(stores, { customerId: id });
    assert.equal(result.stores[WADA].length, 2);
    assert.equal(result.removed[WADA], undefined);
  }
});

test('2 compound placeholder id never purges', () => {
  for (const id of ['unknown / tbd', '{customer id}', 'unknown-tbd', 'نامعلوم / کوئی نہیں']) {
    const stores = { [WADA]: [{ customer: id }, { customer: 'CUST-1' }] };
    const result = P.purgeCustomerHistoryStores(stores, { customerId: id });
    assert.equal(result.stores[WADA].length, 2, id);
  }
  // A real id containing a placeholder word still purges.
  const stores = { [WADA]: [{ customer: 'unknown-1' }] };
  assert.equal(P.purgeCustomerHistoryStores(stores, { customerId: 'unknown-1' }).stores[WADA].length, 0);
});

test('3 slash/dot/underscore id spellings purge as one customer, case kept', () => {
  const stores = { [WADA]: [{ customer: 'C/1' }, { customer: 'C.1' }, { customer: 'C_1' }, { customer: 'c-1' }, { customer: 'CUST-2' }] };
  const result = P.purgeCustomerHistoryStores(stores, { customerId: 'C-1' });
  assert.deepEqual(result.stores[WADA].map((row) => row.customer), ['c-1', 'CUST-2']);
});

test('4 dispute row id getter throwing never crashes the purge', () => {
  const row = { customerId: 'CUST-1' };
  Object.defineProperty(row, 'id', { get() { throw new Error('boom'); } });
  const stores = { [DISPUTE]: [row], [WADA]: [{ customer: 'CUST-1' }, { customer: 'CUST-2' }] };
  const result = P.purgeCustomerHistoryStores(stores, { customerId: 'CUST-1' });
  assert.deepEqual(result.stores[WADA].map((r) => r.customer), ['CUST-2']);
});

test('5 route container getter throwing leaves that store, others purge', () => {
  const badNotes = { date: '2026-12-22' };
  Object.defineProperty(badNotes, 'notes', { get() { throw new Error('boom'); } });
  const container = { 'CUST-1': 'pattern note' };
  Object.defineProperty(container, 'CUST-2', { enumerable: true, get() { throw new Error('boom'); } });
  const stores = {
    [NOTES]: badNotes,
    [OUTCOMES]: { date: '2026-12-22', outcomes: container },
    [WADA]: [{ customer: 'CUST-1' }],
  };
  const result = P.purgeCustomerHistoryStores(stores, { customerId: 'CUST-1' });
  assert.equal(result.stores[WADA].length, 0);
  assert.equal(result.stores[NOTES], badNotes);
  assert.equal(result.removed[NOTES], undefined);
  assert.equal(result.removed[OUTCOMES], undefined);
});

test('6 restore bundle outside the registry never writes undefined over a store', () => {
  const store = new Map([['other_key', '"keep"'], [WADA, '[{"customer":"CUST-9"}]']]);
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  P.restoreCustomerHistoryToStorage(storage, {
    other_key: [{ index: 0, row: { customer: 'CUST-1' } }],
    [WADA]: 'not-an-array',
  });
  assert.equal(store.get('other_key'), '"keep"');
  assert.equal(store.get(WADA), '[{"customer":"CUST-9"}]');
});

test('7 restore index getter skips one entry; unsafe-integer id never purges', () => {
  const bad = { row: { customer: 'CUST-9' } };
  Object.defineProperty(bad, 'index', { get() { throw new Error('boom'); } });
  const restored = P.restoreCustomerHistoryStores(
    { [WADA]: [{ customer: 'CUST-2' }] },
    { [WADA]: [bad, { index: 0, row: { customer: 'CUST-1' } }] },
  );
  assert.deepEqual(restored[WADA].map((row) => row.customer), ['CUST-1', 'CUST-2']);
  const stores = { [WADA]: [{ customer: 9007199254740993 }] };
  const result = P.purgeCustomerHistoryStores(stores, { customerId: 9007199254740993 });
  assert.equal(result.stores[WADA].length, 1);
});

test('8 bills/baqaya/payments getter throwing is record-unreadable, never clean', () => {
  const billsThrow = { id: 'CUST-1', manualBaqaya: [] };
  Object.defineProperty(billsThrow, 'bills', { get() { throw new Error('boom'); } });
  const baqayaThrow = { id: 'CUST-1', bills: [] };
  Object.defineProperty(baqayaThrow, 'manualBaqaya', { get() { throw new Error('boom'); } });
  const bill = { id: 'BILL-1' };
  Object.defineProperty(bill, 'payments', { get() { throw new Error('boom'); } });
  for (const customer of [billsThrow, baqayaThrow, { id: 'CUST-1', bills: [bill], manualBaqaya: [] }]) {
    const check = D.customerDeleteCleanCheck(customer, fig);
    assert.equal(check.clean, false);
    assert.ok(check.reasons.includes('record-unreadable'));
    assert.match(D.customerDeleteRefusalText(check), /could not be read/);
  }
  // A genuinely missing list still reads as empty (existing flow).
  assert.equal(D.customerDeleteCleanCheck({ id: 'CUST-1' }, fig).clean, true);
});

test('9 sparse money lists are unreadable, never empty', () => {
  const sparseBills = [];
  sparseBills.length = 2;
  const sparsePayments = [];
  sparsePayments.length = 1;
  const sparseBaqaya = [];
  sparseBaqaya.length = 1;
  for (const customer of [
    { id: 'CUST-1', bills: sparseBills, manualBaqaya: [] },
    { id: 'CUST-1', bills: [{ id: 'BILL-1', payments: sparsePayments }], manualBaqaya: [] },
    { id: 'CUST-1', bills: [], manualBaqaya: sparseBaqaya },
  ]) {
    const check = D.customerDeleteCleanCheck(customer, fig);
    assert.equal(check.clean, false);
    assert.ok(check.reasons.includes('record-unreadable'));
  }
});

test('10 compound placeholder customer/bill id names no record', () => {
  for (const id of ['unknown-tbd', '{id}', 'unknown / pending']) {
    assert.equal(D.customerDeleteCleanCheck({ id, bills: [], manualBaqaya: [] }, fig).clean, false, id);
  }
  const check = D.customerDeleteCleanCheck(
    { id: 'CUST-1', bills: [{ id: 'unknown-tbd' }, { id: 'unknown-tbd' }], manualBaqaya: [] }, fig,
  );
  assert.equal(check.billCount, 2);
});

test('11 slash/dot bill and payment spellings count once', () => {
  const check = D.customerDeleteCleanCheck({
    id: 'CUST-1',
    bills: [{ id: 'B/1', payments: [{ id: 'P/1' }, { id: 'P-1' }, { id: 'P.1' }] }, { id: 'B-1' }, { id: 'B.1' }],
    manualBaqaya: [],
  }, fig);
  assert.equal(check.billCount, 1);
  assert.equal(check.paymentCount, 1);
});

test('12 refusal names the reason even when its count reads zero', () => {
  // Deliberate pin kept: has-bills with a zero count is
  // inconsistent data and stays "could not be checked".
  const bills = D.customerDeleteRefusalText({
    reasons: ['has-bills'], billCount: 0, paymentCount: 0, baqayaEntryCount: 0,
    duesCents: 0, baqayaOutstandingCents: 0,
  });
  assert.match(bills, /could not be checked/);
  const payments = D.customerDeleteRefusalText({
    reasons: ['has-payments'], billCount: 0, paymentCount: 0, baqayaEntryCount: 0,
    duesCents: 0, baqayaOutstandingCents: 0,
  });
  assert.match(payments, /payments recorded/);
});

test('13 absurd count is unknown in the refusal, never an exact figure', () => {
  const text = D.customerDeleteRefusalText({
    reasons: ['has-bills'], billCount: 1e20, paymentCount: 0, baqayaEntryCount: 0,
    duesCents: 0, baqayaOutstandingCents: 0,
  });
  assert.match(text, /unknown number of bills/);
  assert.ok(!text.includes('9,007,199,254,740,991'));
  const figure = D.customerDeleteRefusalText({
    reasons: ['has-dues'], billCount: 0, paymentCount: 0, baqayaEntryCount: 0,
    duesCents: 1e20, baqayaOutstandingCents: 0,
  });
  assert.ok(!figure.includes('9,007,199,254,740,991'));
});

test('14 slash/dot/space reference spelling cannot merge a record into itself', () => {
  for (const ref of ['C/1', 'C.1', 'C 1', 'C_1']) {
    assert.equal(M.normalizeCustomerRecordMerge({ ...merge, survivingRecord: 'C-1', mergedAwayRecord: ref }), null, ref);
  }
  assert.ok(M.normalizeCustomerRecordMerge({ ...merge, survivingRecord: 'C-1', mergedAwayRecord: 'C-2' }));
});

test('15 zero record reference never makes a merge note', () => {
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, survivingRecord: '0' }), null);
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, mergedAwayRecord: '00' }), null);
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, id: '0' }), null);
});

test('16 compound placeholder operator/approver/field refused or skipped', () => {
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, operator: 'unknown / pending' }), null);
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, approver: 'نامعلوم / کوئی نہیں' }), null);
  const note = M.normalizeCustomerRecordMerge({ ...merge, fieldsCarriedOver: ['unknown / pending', '-', 'phone'] });
  assert.deepEqual(note.fieldsCarriedOver, ['phone']);
});

test('17 history/list element getters never crash the merge note', () => {
  const record = { reference: 'CUST-1', dues: 1000 };
  Object.defineProperty(record, 'history', { get() { throw new Error('boom'); } });
  const history = M.customerRecordMergeMergedHistory(merge, [record, { reference: 'CUST-2', dues: 2000, history: [] }]);
  assert.equal(history.dues, 3000);
  const list = [merge];
  Object.defineProperty(list, '1', { enumerable: true, get() { throw new Error('boom'); } });
  list.length = 2;
  assert.equal(M.normalizeCustomerRecordMergeList(list).length, 1);
  const records = [{ reference: 'CUST-1', dues: 1000, history: [] }, { reference: 'CUST-2', dues: 2000, history: [] }];
  Object.defineProperty(records, '2', { enumerable: true, get() { throw new Error('boom'); } });
  records.length = 3;
  assert.equal(M.customerRecordMergeMergedHistory(merge, records).dues, 3000);
});

test('18 slash/dot merge date stores canonical, impossible day refuses', () => {
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, mergeDate: '2026/12/21' }).mergeDate, '2026-12-21');
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, mergeDate: '2026.12.21' }).mergeDate, '2026-12-21');
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, mergeDate: '2026/02/30' }), null);
});

test('19 absurd merged dues refuse, grouped and Urdu-digit dues stay', () => {
  assert.equal(M.normalizeCustomerRecordMergeDues(1000000000), null);
  assert.equal(M.normalizeCustomerRecordMergeDues('1,000,000,000'), null);
  assert.equal(M.normalizeCustomerRecordMergeDues(999999999), 999999999);
  assert.equal(M.normalizeCustomerRecordMergeDues('3,000'), 3000);
  assert.equal(M.normalizeCustomerRecordMergeDues('۳۰۰۰'), 3000);
  assert.equal(M.normalizeCustomerRecordMerge({ ...merge, mergedDues: 1000000000 }), null);
});

test('20 CSV invisible formula opener opens as text, semicolon stays in its cell', () => {
  const invisible = M.customerRecordMergeCsv([{ ...merge, operator: '\u00AD=2+2' }]);
  assert.ok(!invisible.includes(',\u00AD='));
  assert.ok(invisible.includes("'"));
  const bom = M.customerRecordMergeCsv([{ ...merge, operator: '\uFEFF=2+2' }]);
  assert.ok(!bom.includes(',=2+2'));
  const semicolon = M.customerRecordMergeCsv([{
    ...merge, survivingRecord: 'CUST-1;X', recordsMerged: ['CUST-1;X', 'CUST-2'],
  }]);
  assert.ok(semicolon.split('\n')[1].includes('"CUST-1;X; CUST-2"'));
});

// --- 5 proactive pins (same feature) ---

test('proactive 1 double restore never duplicates a row', () => {
  const bundle = { [WADA]: [{ index: 0, row: { customer: 'CUST-1' } }] };
  const once = P.restoreCustomerHistoryStores({ [WADA]: [{ customer: 'CUST-2' }] }, bundle);
  const twice = P.restoreCustomerHistoryStores(once, bundle);
  assert.equal(twice[WADA].length, 2);
});

test('proactive 2 refusal and merge text stay one named line for mobile/RTL', () => {
  const check = D.customerDeleteCleanCheck({ id: 'CUST-1', bills: [{ id: 'BILL-1' }], manualBaqaya: [] }, fig);
  const refusal = D.customerDeleteRefusalText(check);
  assert.ok(!refusal.includes('\n'));
  assert.match(refusal, /1 bill recorded/);
  const note = M.customerRecordMergeText(merge);
  assert.ok(!note.includes('\n'));
  assert.match(note, /CUST-2 merged into CUST-1/);
});

test('proactive 3 restore never overwrites a newer route entry', () => {
  const restored = P.restoreCustomerHistoryStores(
    { [NOTES]: { date: '2026-12-22', notes: { 'CUST-1': 'newer pattern note' } } },
    { [NOTES]: { 'CUST-1': 'older pattern note', 'CUST-2': 'pattern note' } },
  );
  assert.equal(restored[NOTES].notes['CUST-1'], 'newer pattern note');
  assert.equal(restored[NOTES].notes['CUST-2'], 'pattern note');
});

test('proactive 4 zero bloat: registry frozen at 42 stores, no new keys', () => {
  assert.equal(P.CUSTOMER_HISTORY_STORES.length, 42);
  assert.ok(Object.isFrozen(P.CUSTOMER_HISTORY_STORES));
});

test('proactive 5 advisory only: clean check and merge note change nothing', () => {
  const customer = Object.freeze({ id: 'CUST-1', bills: Object.freeze([]), manualBaqaya: Object.freeze([]) });
  assert.equal(D.customerDeleteCleanCheck(customer, fig).clean, true);
  const frozenMerge = Object.freeze({ ...merge });
  assert.equal(M.normalizeCustomerRecordMerge(frozenMerge).mergedDues, 3000);
  assert.equal(M.recordCustomerRecordMerge(Object.freeze([]), frozenMerge).length, 1);
});
