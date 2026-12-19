// Add Customer plan/import re-audit JS batch (2026-12-20): customer-plan +
// bulk-customer-import + customer-import guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePlan, applyCustomerPlan, parsePlanFee } from '../customer-plan.js';
import {
  normalizePhonePlus92, parseBulkImportText, computeBulkStatuses,
  computeBulkStatusesWithEnrich, summarizeBulkRows, importBulkCustomers,
  customerHasPackage
} from '../bulk-customer-import.js';
import { readPdfText } from '../customer-import.js';

const REF = new Date('2026-12-15T00:00:00Z');
const bulk = text => parseBulkImportText(text).rows;

test('fix 1: fullwidth plan fee digits parse like ASCII', () => {
  assert.equal(parsePlanFee('１５００'), 1500);
  assert.equal(normalizePlan({ fee: '１，５００' }).fee, 1500);
});

test('fix 2: currency-marked plan fee parses as the amount meant', () => {
  assert.equal(parsePlanFee('Rs 1,500'), 1500);
  assert.equal(parsePlanFee('PKR 1500/-'), 1500);
  assert.equal(parsePlanFee('1500 Rs'), 1500);
  assert.ok(Number.isNaN(parsePlanFee('Rs')));
});

test('fix 3: hex/scientific plan fee spellings are junk, never billed', () => {
  assert.ok(Number.isNaN(parsePlanFee('0x5dc')));
  assert.ok(Number.isNaN(parsePlanFee('1e5')));
  assert.throws(() => normalizePlan({ fee: '1e5' }), /greater than zero/);
});

test('fix 4: plan fee ceiling matches the importers', () => {
  assert.equal(normalizePlan({ fee: '999999' }).fee, 999999);
  assert.throws(() => normalizePlan({ fee: '1000000' }), /greater than zero/);
  assert.throws(() => normalizePlan({ fee: '999999999' }), /greater than zero/);
});

test('fix 5: forged non-text fee never falls back to the package price', () => {
  assert.ok(Number.isNaN(parsePlanFee([])));
  assert.ok(Number.isNaN(parsePlanFee([1500])));
  assert.ok(Number.isNaN(parsePlanFee(true)));
  assert.throws(() => normalizePlan({ packageId: '5mbps-150gb', fee: [] }), /greater than zero/);
});

test('fix 6: package draft/import variants still match the catalogue', () => {
  assert.equal(normalizePlan({ packageId: '５ＭＢＰＳ-１５０ＧＢ' }).packageLabel, '5Mbps / 150GB');
  assert.equal(normalizePlan({ packageId: '5Mbps / 150GB' }).fee, 1500);
  assert.equal(normalizePlan({ packageId: '5 mbps 150 gb' }).packageLabel, '5Mbps / 150GB');
  assert.throws(() => normalizePlan({ packageId: '7mbps-150gb' }), /available packages/);
});

test('fix 7: already-applied plan tolerates stored label spacing/case', () => {
  const state = { customers: [{
    id: 'fake-1', customerNumber: 901, name: 'Pattern Fake 01',
    packageSpeed: ' 5mbps /  150GB ', monthlySellingAmount: '1500',
    connectionDate: '2026-12-01', bills: [{ month: '2026-12', dueAmount: 1500 }],
    packageHistory: []
  }] };
  const res = applyCustomerPlan(state, 'fake-1',
    { packageLabel: '5Mbps / 150GB', fee: 1500, connectionDate: '2026-12-01' }, REF);
  assert.equal(res.alreadyApplied, true);
  assert.equal(res.nextState, state);
});

test('fix 8: placeholder mobile numbers are unusable, not stored', () => {
  assert.equal(normalizePhonePlus92('0300-0000000'), '');
  assert.equal(normalizePhonePlus92('0333-3333333'), '');
  assert.equal(normalizePhonePlus92('03001112223'), '+923001112223');
  const [row] = bulk('Name,Phone,Package,Fee\nPattern Fake,0300-0000000,5Mbps,1500');
  assert.equal(computeBulkStatuses([row], [])[0].status, 'error');
});

test('fix 9: Mobile/Cell/Contact Number headers map to phone', () => {
  for (const head of ['Mobile Number', 'Cell Number', 'Contact Number']) {
    const [row] = bulk(`Name,${head},Package,Fee,Area\nPattern Fake,03001112223,5Mbps,1500,Block A`);
    assert.equal(row.phone, '+923001112223', head);
  }
});

test('fix 10: currency fee headers map to fee', () => {
  for (const head of ['Monthly Fee (PKR)', 'Fee (Rs)', 'Fee (PKR)']) {
    const [row] = bulk(`Name,Phone,Package,${head},Area\nPattern Fake,03001112223,5Mbps,1500,Block A`);
    assert.equal(row.fee, 1500, head);
    assert.equal(row.packageLabel, '5Mbps / 150GB', head);
  }
});

test('fix 11: stored Connection ID restored as text still duplicate-guards', () => {
  const [row] = bulk('Connection ID,Name,Phone,Package,Fee\n101,Pattern Fake,03001112223,5Mbps,1500');
  const existing = [{ id: 'fake-old', customerNumber: '101', name: 'Pattern Old', phone: '', archived: false }];
  assert.equal(computeBulkStatuses([row], existing)[0].status, 'duplicate-connection');
});

test('fix 12: forged status/summary inputs never crash the preview', () => {
  const row = { name: 'Pattern Fake', fee: 1500, phone: '', phoneRaw: '', connectionId: null, line: 1, include: null };
  assert.equal(computeBulkStatuses([row, null], [null])[0].status, 'ok');
  assert.deepEqual(computeBulkStatuses(null, null), []);
  assert.deepEqual(summarizeBulkRows([{ included: true }, null]),
    { total: 1, ready: 1, skipped: 0, attention: 1, duplicates: 0 });
});

test('fix 13: ticked missing-fee row keeps its package label and date', () => {
  const res = importBulkCustomers({ customers: [] }, [{
    included: true, name: 'Pattern Fake', phone: '', area: 'Block A', address: '',
    urduName: '', connectionId: null, packageLabel: '5Mbps / 150GB', fee: null, line: 1
  }], { referenceDate: REF, connectionDate: '2026-12-10' });
  const added = res.nextState.customers.at(-1);
  assert.equal(added.packageSpeed, '5Mbps / 150GB');
  assert.equal(added.connectionDate, '2026-12-10');
  assert.equal(added.monthlySellingAmount, null);
  assert.equal(res.billed, 0);
});

test('fix 14: unquoted address tail is kept, not dropped', () => {
  const [headed] = bulk('Name,Phone,Package,Fee,Area,Address\nPattern Fake,03001112223,5Mbps,1500,Block A,House 1, Street 2');
  assert.equal(headed.address, 'House 1, Street 2');
  const [plain] = bulk('Pattern Fake,03001112223,5Mbps,1500,Block A,House 1,Street 2');
  assert.equal(plain.address, 'House 1, Street 2');
});

test('fix 15: headerless ID, Name, Package row parses in register order', () => {
  const [row] = bulk('101,Pattern Fake,5Mbps');
  assert.equal(row.connectionId, 101);
  assert.equal(row.name, 'Pattern Fake');
  assert.equal(row.packageLabel, '5 Mbps');
  const [phoneRow] = bulk('102,Pattern Fake,03001112223');
  assert.equal(phoneRow.phone, '+923001112223');
});

test('fix 16: enrich fills a real phone over a stored placeholder', () => {
  const row = {
    name: 'Pattern Fake', fee: 1500, phone: '+923001112223', phoneRaw: '03001112223',
    connectionId: 101, line: 1, include: null, area: 'Block A',
    packageLabel: '5Mbps / 150GB', packageId: '5mbps-150gb', feeInvalid: false
  };
  const existing = [{
    id: 'fake-old', customerNumber: 101, name: 'Pattern Fake', phone: '0300-0000000',
    mohalla: 'Block A', archived: false, packageSpeed: '5Mbps / 150GB', monthlySellingAmount: 1500
  }];
  const [status] = computeBulkStatusesWithEnrich([row], existing, { enrich: true });
  assert.equal(status.status, 'enrich');
  assert.equal(status.enrich.phone, 'fill');
});

test('fix 17: placeholder package label counts as no package', () => {
  assert.equal(customerHasPackage({ packageSpeed: '-', monthlySellingAmount: 0 }), false);
  assert.equal(customerHasPackage({ packageSpeed: 'No package', monthlySellingAmount: null }), false);
  assert.equal(customerHasPackage({ packageSpeed: '5Mbps / 150GB', monthlySellingAmount: null }), true);
  assert.equal(customerHasPackage({ packageSpeed: '-', monthlySellingAmount: 1500 }), true);
});

test('fix 18: preview fee edit reads grouped/currency fees and rejects bad ones', () => {
  const ui = readFileSync(new URL('../customer-import.js', import.meta.url), 'utf8');
  assert.match(ui, /const cleaned = raw/);
  assert.match(ui, /rounded >= 1 && rounded <= MAX_IMPORT_FEE/);
  assert.match(ui, /feeInvalid: raw !== '' && !valid/);
  assert.doesNotMatch(ui, /const n = raw === '' \? null : Number\(raw\);/);
});

test('fix 19: one malformed PDF item does not lose the page', async () => {
  const fakeFile = { arrayBuffer: async () => new ArrayBuffer(4) };
  const item = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] });
  const fakePdfjs = {
    GlobalWorkerOptions: {},
    getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items: [
      item('Pattern Fake', 10, 700), { str: 'broken' }, null, item('5MBPS', 100, 700), item('1500', 200, 700)
    ] }) }) }) })
  };
  assert.equal(await readPdfText(fakeFile, { importer: async () => fakePdfjs }), 'Pattern Fake, 5MBPS, 1500');
});

test('fix 20: unreadable PDF gives the paste fallback, not a raw error', async () => {
  const fakeFile = { arrayBuffer: async () => { throw new Error('raw boom'); } };
  const fakePdfjs = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 0 }) }) };
  await assert.rejects(
    readPdfText(fakeFile, { importer: async () => fakePdfjs }),
    /Could not read that PDF.*paste/);
});
