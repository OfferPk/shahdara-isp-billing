import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, addCustomer } from '../core.js';
import {
  parseFreeLine, computeStatuses, updateRowPackage, importCustomers, undoImport
} from '../customer-import-core.js';
import {
  parseBulkImportText, computeBulkStatuses, computeBulkStatusesWithEnrich,
  importBulkCustomers, importBulkCustomersWithEnrich, customerHasPackage
} from '../bulk-customer-import.js';
import { readPdfText } from '../customer-import.js';

const REF = new Date('2026-12-20T12:00:00+05:00');
const row = (o = {}) => ({ name: 'Pattern Fake', phone: '03001234567', fee: 2000, line: 1, ...o });

test('1 placeholder mobile is a phone error, never ok or duplicate', () => {
  assert.equal(computeStatuses([row({ phone: '03000000000' })], [])[0].status, 'error');
  assert.equal(computeStatuses([row({ phone: '03333333333' })], [])[0].status, 'error');
  const existing = [{ name: 'Other Fake', phone: '03000000000', customerNumber: 7 }];
  assert.equal(computeStatuses([row({ phone: '03000000000' })], existing)[0].status, 'error');
});

test('2 archived-by-status or haan customer does not block as duplicate', () => {
  for (const old of [
    { name: 'Pattern Fake', phone: '03001234567', customerNumber: 7, status: 'archived' },
    { name: 'Pattern Fake', phone: '03001234567', customerNumber: 7, archived: 'haan' },
    { name: 'Pattern Fake', phone: '03001234567', customerNumber: 7, archived: 'yes' }
  ]) assert.equal(computeStatuses([row()], [old])[0].status, 'ok');
});

test('3 non-boolean include never ticks a duplicate row', () => {
  const existing = [{ name: 'Pattern Fake', phone: '03001234567', customerNumber: 7 }];
  const [r] = computeStatuses([row({ include: 'false' })], existing);
  assert.equal(r.status, 'duplicate');
  assert.equal(r.included, false);
});

test('4 parenthesised phone parses and does not pollute name or fee', () => {
  const p = parseFreeLine('Pattern Fake (0300) 1234567 5Mbps 3000');
  assert.equal(p.phone, '03001234567');
  assert.equal(p.name, 'Pattern Fake');
  assert.equal(p.fee, 3000);
  assert.equal(p.feeInvalid, false);
});

test('5 placeholder package label is cleared on row package edit', () => {
  for (const label of ['unknown', 'N/A', 'not set', '-']) {
    const r = updateRowPackage({ fee: 2000, feeFromPackage: false }, label);
    assert.equal(r.packageLabel, '', label);
    assert.equal(r.packageId, null);
  }
});

test('6 invalid typed fee on package edit is flagged, not kept', () => {
  const r = updateRowPackage({ fee: 'abc', feeFromPackage: false }, '5 Mbps / 200GB');
  assert.equal(r.fee, null);
  assert.equal(r.feeInvalid, true);
});

test('7 core import rolls back the row when the plan step throws', () => {
  const r = importCustomers(createInitialState(),
    [row({ area: 'Pattern Mohalla', packageLabel: '5 Mbps / 200GB', included: true })],
    { referenceDate: REF, connectionDate: 'not-a-date' });
  assert.equal(r.added, 0);
  assert.equal(r.failed.length, 1);
  assert.equal(r.nextState.customers.length, 0);
});

test('8 core import with invalid state never returns a null nextState', () => {
  const r = importCustomers(null, [row({ included: true })], { referenceDate: REF });
  assert.equal(r.added, 0);
  assert.notEqual(r.nextState, null);
  assert.equal(r.failed.length, 1);
});

test('9 undo matches numeric and text ids and survives null state', () => {
  const st = { customers: [{ id: 9, customerNumber: 9, bills: [] }], nextCustomerNumber: 10 };
  assert.equal(undoImport(st, ['9']).removed, 1);
  assert.equal(undoImport(null, ['9']).removed, 0);
});

test('10 bulk leading empty cells do not shift columns', () => {
  const { rows } = parseBulkImportText('Name\tPhone\tPackage\tFee\tArea\n\t\t5Mbps\t2000\tPattern Mohalla');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, '');
  assert.equal(rows[0].phoneRaw, '');
  assert.equal(rows[0].fee, 2000);
  assert.equal(rows[0].area, 'Pattern Mohalla');
});

test('11 bulk archived-by-status phone is live-only and ID detail says archived', () => {
  const old = { name: 'Old Fake', phone: '03001234567', customerNumber: 7, status: 'archived' };
  const byPhone = computeBulkStatuses(
    [{ name: 'Pattern Fake', phone: '+923001234567', phoneRaw: '03001234567', fee: 2000, line: 1, connectionId: null }], [old]);
  assert.equal(byPhone[0].status, 'ok');
  const byId = computeBulkStatuses(
    [{ name: 'Pattern Fake', phone: '', phoneRaw: '', fee: 2000, line: 1, connectionId: 7 }], [old]);
  assert.equal(byId[0].status, 'duplicate-connection');
  assert.match(byId[0].detail, /archived/i);
});

test('12 bulk import survives null rows and a null row', () => {
  assert.equal(importBulkCustomers(createInitialState(), null).added, 0);
  const r = importBulkCustomers(createInitialState(),
    [null, { name: 'Pattern Fake', phone: '+923001234567', area: 'Pattern Mohalla', address: '', urduName: '', connectionId: null, packageLabel: '', fee: null, included: true, line: 2 }],
    { referenceDate: REF });
  assert.equal(r.added, 1);
});

test('13 Excel connection id forms keep the register id', () => {
  for (const idCell of ['+101', '101.0', '0101']) {
    const { rows } = parseBulkImportText(
      `Connection ID\tName\tPhone\tPackage\tFee\tArea\n${idCell}\tPattern Fake\t03001234567\t5Mbps\t2000\tPattern Mohalla`);
    assert.equal(rows[0].connectionId, 101, idCell);
  }
});

test('14 placeholder package labels count as no package', () => {
  for (const label of ['unknown', '0 Mbps', 'N/A.', 'not set', 'نامعلوم']) {
    assert.equal(customerHasPackage({ packageSpeed: label, monthlySellingAmount: 0 }), false, label);
  }
  assert.equal(customerHasPackage({ packageSpeed: '5Mbps / 200GB', monthlySellingAmount: 0 }), true);
});

const enrichRows = () => parseBulkImportText(
  'Connection ID\tName\tPhone\tPackage\tFee\tArea\n101\tPattern Fake\t03001234567\t5Mbps / 200GB\t2000\tPattern Mohalla').rows;
const existing101 = (o = {}) => ({
  id: 'c101', name: 'Pattern Fake', phone: '', customerNumber: 101,
  mohalla: 'Pattern Mohalla', packageSpeed: '', monthlySellingAmount: 0, ...o
});

test('15 enrich resolves a text-restored customer number', () => {
  const [r] = computeBulkStatusesWithEnrich(enrichRows(), [existing101({ customerNumber: '101' })], { enrich: true });
  assert.equal(r.status, 'enrich');
  assert.equal(r.enrich.customerId, 'c101');
});

test('16 enrich with two customers sharing the number is ambiguous', () => {
  const [r] = computeBulkStatusesWithEnrich(enrichRows(),
    [existing101(), existing101({ id: 'c102', name: 'Other Fake', mohalla: 'Other Mohalla' })], { enrich: true });
  assert.equal(r.status, 'enrich-ambiguous');
  assert.equal(r.included, false);
});

test('17 enrich write rechecks blanks and never overwrites stored phone or package', () => {
  let s = addCustomer(createInitialState(), 'Pattern Fake', REF, { phone: '03009998888', mohalla: 'Pattern Mohalla' });
  const id = s.customers.at(-1).id;
  s = { ...s, customers: s.customers.map(c => ({ ...c, packageSpeed: '15Mbps Unlimited', monthlySellingAmount: 3000 })) };
  const rows = [{ status: 'enrich', included: true, line: 1, name: 'Pattern Fake', phone: '+923001234567', packageLabel: '5 Mbps / 200GB', fee: 2000, enrich: { customerId: id, phone: 'fill', package: 'fill' } }];
  const r = importBulkCustomersWithEnrich(s, rows, { referenceDate: REF });
  const c = r.nextState.customers.find(x => x.id === id);
  assert.equal(c.phone, '03009998888');
  assert.equal(c.monthlySellingAmount, 3000);
  assert.equal(r.enrichedPhones, 0);
  assert.equal(r.enrichedPackages, 0);
});

test('18 enrich write never prices a free connection on a stale verdict', () => {
  let s = addCustomer(createInitialState(), 'Pattern Fake', REF, { phone: '', mohalla: 'Pattern Mohalla' });
  const id = s.customers.at(-1).id;
  s = { ...s, customers: s.customers.map(c => ({ ...c, isFreeConnection: true })) };
  const rows = [{ status: 'enrich', included: true, line: 1, name: 'Pattern Fake', phone: '', packageLabel: '5 Mbps / 200GB', fee: 2000, enrich: { customerId: id, phone: 'absent', package: 'fill' } }];
  const r = importBulkCustomersWithEnrich(s, rows, { referenceDate: REF });
  const c = r.nextState.customers.find(x => x.id === id);
  assert.notEqual(c.monthlySellingAmount, 2000);
  assert.equal(r.enrichedPackages, 0);
  assert.equal(r.billed, 0);
});

test('19 bulk import rolls back the row and its id when the plan step throws', () => {
  const r = importBulkCustomers(createInitialState(),
    [{ name: 'Pattern Fake', phone: '+923001234567', area: 'Pattern Mohalla', address: '', urduName: '', connectionId: 101, packageLabel: '5 Mbps / 200GB', fee: 2000, included: true, line: 1 }],
    { referenceDate: REF, connectionDate: 'not-a-date' });
  assert.equal(r.added, 0);
  assert.equal(r.failed.length, 1);
  assert.equal(r.nextState.customers.length, 0);
});

test('20 one malformed PDF text item does not lose the page', async () => {
  const page = { getTextContent: async () => ({ items: [
    { str: 123, transform: [0, 0, 0, 0, 10, 20] },
    { str: 'Pattern Fake, 5Mbps, 3000', transform: [0, 0, 0, 0, 10, 10] }
  ] }) };
  const fakePdf = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: { numPages: 1, getPage: async () => page } }) };
  const out = await readPdfText({ arrayBuffer: async () => new ArrayBuffer(8) }, { importer: async () => fakePdf });
  assert.equal(out, 'Pattern Fake, 5Mbps, 3000');
});
