// Add Customer ID/count clarity batch: ID 114 vs total 104 root fix.
// Pattern-fake gap seed only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as core from '../core.js';
const { addCustomer, deleteCustomer, archiveCustomer, readState,
  createInitialState, createJsonBackup, previewJsonBackupMerge } = core;
const customerCountSummary = core.customerCountSummary;

const mk = (n, over = {}) => ({
  id: 'fake-' + n, customerNumber: n, name: 'Fake ' + n,
  archived: false, serviceStatus: 'active', bills: [], incidents: [], ...over,
});
// 10 records, IDs 1-7,9,11,13 (gaps 8,10,12), 2 archived, counter 14.
const seed = () => ({
  version: 1, nextCustomerNumber: 14,
  customers: [1, 2, 3, 4, 5, 6, 7, 9, 11, 13].map((n) => mk(n, (n === 9 || n === 13) ? { archived: true } : {})),
});
const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

test('1 count summary explains ID vs total: total/active/archived/gaps/next', () => {
  const s = customerCountSummary(seed());
  assert.equal(s.totalRecords, 10);
  assert.equal(s.activeCustomers, 8);
  assert.equal(s.archivedCustomers, 2);
  assert.equal(s.highestNumber, 13);
  assert.equal(s.nextNumber, 14);
  assert.equal(s.gapCount, 3);
});

test('2 next-ID preview equals the ID addCustomer actually assigns', () => {
  const before = customerCountSummary(seed());
  const after = addCustomer(seed(), 'Fake New', new Date('2026-12-20T10:00:00'));
  assert.equal(after.customers.at(-1).customerNumber, before.nextNumber);
  const s = customerCountSummary(after);
  assert.equal(s.totalRecords, 11);
  assert.equal(s.activeCustomers, 9);
  assert.equal(s.nextNumber, 15);
  assert.equal(s.gapCount, 3);
});

test('3 delete then add never reuses the deleted ID, gap grows', () => {
  let state = addCustomer(seed(), 'Fake New', new Date('2026-12-20T10:00:00'));
  state = deleteCustomer(state, state.customers.at(-1).id);
  state = addCustomer(state, 'Fake Newer', new Date('2026-12-20T11:00:00'));
  assert.equal(state.customers.at(-1).customerNumber, 15);
  assert.equal(customerCountSummary(state).gapCount, 4);
});

test('4 deleting the highest ID with a missing counter still never reuses it', () => {
  const state = { version: 1, customers: [mk(1), mk(2), mk(3)] };
  const afterDelete = deleteCustomer(state, 'fake-3');
  assert.ok(afterDelete.nextCustomerNumber >= 4);
  const afterAdd = addCustomer(afterDelete, 'Fake New', new Date('2026-12-20T10:00:00'));
  assert.equal(afterAdd.customers.at(-1).customerNumber, 4);
});

test('5 requested gap ID below the counter is refused (deleted ID reuse)', () => {
  assert.throws(
    () => addCustomer(seed(), 'Fake Gap', new Date(), { requestedCustomerNumber: 8 }),
    /already|reuse|issued/i,
  );
});

test('6 requested future ID honoured, counter jumps, gap stays explained', () => {
  const state = addCustomer(seed(), 'Fake Future', new Date(), { requestedCustomerNumber: 20 });
  assert.equal(state.customers.at(-1).customerNumber, 20);
  assert.equal(state.nextCustomerNumber, 21);
  const s = customerCountSummary(state);
  assert.equal(s.nextNumber, 21);
  assert.equal(s.gapCount, 9);
});

test('7 archive moves active to archived, total/ID/next unchanged', () => {
  const state = archiveCustomer(seed(), 'fake-1', new Date('2026-12-20T10:00:00'));
  const s = customerCountSummary(state);
  assert.equal(s.totalRecords, 10);
  assert.equal(s.activeCustomers, 7);
  assert.equal(s.archivedCustomers, 3);
  assert.equal(s.nextNumber, 14);
  assert.equal(state.customers.find((c) => c.id === 'fake-1').customerNumber, 1);
});

test('8 readState keeps an ahead counter and raises a low/missing one', () => {
  const storage = (obj) => ({ getItem: () => JSON.stringify(obj) });
  const ahead = readState(storage({ version: 1, nextCustomerNumber: 14, customers: [mk(1), mk(13)] }));
  assert.equal(ahead.nextCustomerNumber, 14);
  const low = readState(storage({ version: 1, nextCustomerNumber: 2, customers: [mk(1), mk(13)] }));
  assert.equal(low.nextCustomerNumber, 14);
  const missing = readState(storage({ version: 1, customers: [mk(1), mk(13)] }));
  assert.equal(missing.nextCustomerNumber, 14);
  const summary = customerCountSummary(ahead);
  assert.equal(summary.nextNumber, 14);
  assert.equal(summary.gapCount, 11);
});

test('9 backup counter travels and merge never produces a NaN counter', () => {
  const base = createInitialState(['Fake One', 'Fake Two']);
  base.nextCustomerNumber = 14;
  const backup = createJsonBackup(base, new Date('2026-12-20T10:00:00'));
  assert.equal(JSON.parse(backup).state.nextCustomerNumber, 14);
  const existing = createInitialState(['Fake One', 'Fake Two']);
  existing.nextCustomerNumber = 'garbage';
  const preview = previewJsonBackupMerge(existing, backup);
  const merged = preview.state ?? preview;
  assert.ok(Number.isSafeInteger(merged.nextCustomerNumber));
  assert.ok(merged.nextCustomerNumber >= 14);
});

test('10 summary breakdown: service status, archived spelling, duplicates', () => {
  const s = customerCountSummary({ nextCustomerNumber: 6, customers: [
    mk(1, { serviceStatus: 'active' }),
    mk(2, { serviceStatus: 'offline' }),
    mk(3, { serviceStatus: 'not-set' }),
    mk(4, { archived: 'true' }),
    mk(4, { id: 'fake-4b' }),
    mk(0, { id: 'fake-0' }),
  ] });
  assert.equal(s.totalRecords, 6);
  assert.equal(s.archivedCustomers, 1);
  assert.equal(s.serviceActive, 3);
  assert.equal(s.serviceOffline, 1);
  assert.equal(s.serviceNotSet, 1);
  assert.equal(s.duplicateNumbers, 1);
  assert.equal(s.invalidNumbers, 1);
});

test('11 getter-throw rows never crash the count summary', () => {
  const bad = Object.defineProperty({ id: 'fake-x' }, 'customerNumber', { get() { throw new Error('boom'); } });
  const s = customerCountSummary({ nextCustomerNumber: 3, customers: [bad, mk(1), mk(2)] });
  assert.equal(s.totalRecords, 3);
  assert.equal(s.nextNumber, 3);
});

test('12 Add Customer dialog shows next ID + counts preview on open', () => {
  assert.match(appSrc, /addCustomerIdCountPreview/);
  assert.match(appSrc, /customerCountSummary\(state\)/);
  assert.match(appSrc, /addcust_id_count_preview/);
});

test('13 add toast carries counts, Urdu and English keys both exist', () => {
  assert.match(appSrc, /addcust_toast_added_counts/);
  assert.equal((navSrc.match(/addcust_toast_added_counts:/g) || []).length, 2);
  assert.equal((navSrc.match(/addcust_id_count_preview:/g) || []).length, 2);
});

test('14 welcome and dashboard counts are labelled total/active/archived', () => {
  assert.match(appSrc, /cust_welcome_count_breakdown/);
  assert.match(appSrc, /dash_kpi_active_breakdown/);
  assert.equal((navSrc.match(/cust_welcome_count_breakdown:/g) || []).length, 2);
  assert.equal((navSrc.match(/dash_kpi_active_breakdown:/g) || []).length, 2);
});
