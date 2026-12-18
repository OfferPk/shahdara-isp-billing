import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, addCustomer } from '../core.js';
import {
  parseCustomerList, parseFreeLine, computeStatuses, importCustomers,
  undoImport, updateRowPackage, normPhone, normalizeDigits, splitRecords
} from '../customer-import-core.js';
import {
  parseBulkImportText, computeBulkStatuses, computeBulkStatusesWithEnrich,
  importBulkCustomers, normalizePhonePlus92
} from '../bulk-customer-import.js';

const urduDigits = s => s.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const bulk = text => parseBulkImportText(text).rows;
const BULK_HEAD = 'Connection ID\tName\tPhone\tPackage\tFee\tArea\n';

test('fix 1: Urdu digits parse in free lines, header CSV and the bulk wizard', () => {
  const [row] = parseCustomerList(urduDigits('ALI, 15MBPS, 3000RS')).rows;
  assert.equal(row.fee, 3000);
  assert.equal(row.packageLabel, '15Mbps Unlimited');
  assert.equal(parseFreeLine(`ALI ${urduDigits('03001234567')} 15MBPS ${urduDigits('3000')}`).phone, '03001234567');
  const [b] = bulk(BULK_HEAD + urduDigits('101\tALI\t03001234567\t15Mbps\t3000\tX'));
  assert.equal(b.connectionId, 101);
  assert.equal(b.phone, '+923001234567');
  assert.equal(b.fee, 3000);
  assert.equal(normPhone(urduDigits('03001234567')), '03001234567');
  assert.equal(normalizePhonePlus92(urduDigits('03001234567')), '+923001234567');
  assert.equal(normalizeDigits('٣٠٠٠'), '3000'); // Arabic-Indic too
  // A stored Urdu-digit phone still duplicate-matches an ASCII row.
  const existing = [{ name: 'OLD', phone: urduDigits('03001234567'), customerNumber: 5, archived: false, id: 'x' }];
  assert.equal(computeBulkStatuses(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t3000'), existing)[0].status, 'duplicate-phone');
});

test('fix 2: quoted multiline CSV cells stay one record with the starting line number', () => {
  const { rows } = parseCustomerList('Name,Package,Fee,Area\n"ALI\nKHAN",15Mbps,3000,X\nBILAL,5Mbps,1500,Y');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'ALI KHAN');
  assert.equal(rows[0].line, 2);
  assert.equal(rows[1].line, 4);
  const [b] = bulk('Name,Phone,Package,Fee,Area\n"ALI\nKHAN",03001234567,15Mbps,3000,X');
  assert.equal(b.name, 'ALI KHAN');
  assert.equal(b.phone, '+923001234567');
  assert.deepEqual(splitRecords('a\n\nb').map(r => r.line), [1, 3]);
});

test('fix 3: pipe-delimited and Urdu-header sheets are detected', () => {
  assert.equal(parseCustomerList('Name|Package|Fee\nALI|15Mbps|3000').rows[0].fee, 3000);
  assert.equal(bulk('Name|Phone|Package|Fee\nALI|03001234567|15Mbps|3000')[0].phone, '+923001234567');
  assert.equal(parseCustomerList('نام,پیکیج,فیس\nALI,15Mbps,3000').rows.length, 1);
  assert.equal(bulk('نام\tفون\tپیکیج\tفیس\nALI\t03001234567\t15Mbps\t3000')[0].fee, 3000);
});

test('fix 4: a typed-but-wrong fee is never silently replaced by the package price', () => {
  for (const fee of ['=3000', '-3000', '0', 'abc', '1000000000']) {
    const [b] = bulk(`Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t${fee}`);
    assert.equal(b.fee, null, fee);
    assert.equal(b.feeInvalid, true, fee);
    assert.equal(computeBulkStatuses([b], [])[0].status, 'error', fee);
  }
  const [neg] = parseCustomerList('ALI, 15MBPS, -3000').rows;
  assert.equal(neg.fee, null);
  assert.equal(computeStatuses([neg], [])[0].status, 'error');
  const [huge] = parseCustomerList('ALI, 15MBPS, 999999999').rows;
  assert.equal(huge.fee, null);
  // Decimal comma in a semicolon sheet is 3000.50 -> 3001, never 300050.
  assert.equal(bulk('Name;Phone;Package;Fee\nALI;03001234567;15Mbps;3000,50')[0].fee, 3001);
  // Paisa rounds to whole rupees instead of truncating.
  assert.equal(parseCustomerList('ALI, 15MBPS, 3000.50').rows[0].fee, 3001);
  assert.equal(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t3000.999')[0].fee, 3001);
  // An absent fee still takes the package price.
  assert.equal(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t')[0].fee, 3000);
});

test('fix 5: an unticked row does not make a later good row a duplicate', () => {
  const core = computeStatuses(parseCustomerList('ALI, 7MBPS\nALI, 7MBPS, 2000').rows, []);
  assert.deepEqual(core.map(r => [r.status, r.included]), [['missing-fee', false], ['ok', true]]);
  const b = computeBulkStatuses(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t7Mbps\t\nBILAL\t03001234567\t7Mbps\t2000'), []);
  assert.deepEqual(b.map(r => [r.status, r.included]), [['missing-fee', false], ['ok', true]]);
  const dupId = computeBulkStatuses(
    bulk(BULK_HEAD + '101\tALI\t03001234567\t15Mbps\t3000\tX\n102\tBILAL\t03001234567\t15Mbps\t3000\tX'),
    [{ customerNumber: 101, name: 'OLD', phone: '03210000000', archived: false, id: 'x' }]);
  assert.deepEqual(dupId.map(r => r.status), ['duplicate-connection', 'ok']);
  // Ticking the first row re-runs statuses and blocks the twin then.
  const rows = parseCustomerList('ALI, 7MBPS\nALI, 7MBPS, 2000').rows;
  rows[0].include = true;
  assert.equal(computeStatuses(rows, [])[1].status, 'dup-file');
});

test('fix 6: core import flags same-phone duplicates even under a different name', () => {
  let state = createInitialState([]);
  state = addCustomer(state, 'ALI KHAN', new Date(), { phone: '03001234567', mohalla: 'X' });
  const rows = computeStatuses(parseCustomerList(
    'OTHER NAME, 15MBPS, 3000, 03001234567\nALI KHAN, 15MBPS, 3000, 03219998877').rows, state.customers);
  assert.equal(rows[0].status, 'duplicate');
  assert.equal(rows[0].included, false);
  // Same name, different phone, and the duplicate row above is unticked:
  // this is a different person and stays addable.
  assert.equal(rows[1].status, 'ok');
  const inFile = computeStatuses(parseCustomerList(
    'ALI, 15MBPS, 3000, 03001234567\nBILAL, 15MBPS, 3000, +923001234567').rows, []);
  assert.deepEqual(inFile.map(r => r.status), ['ok', 'dup-file']);
});

test('fix 7: spreadsheet-formula names are errors; formula area/address is defused', () => {
  const rows = computeStatuses(parseCustomerList('=2+5, 15MBPS, 3000\n+ALI, 15MBPS, 3000').rows, []);
  assert.deepEqual(rows.map(r => [r.status, r.included]), [['error', false], ['error', false]]);
  const [b] = bulk('Name\tPhone\tPackage\tFee\tArea\n=2+5\t03001234567\t15Mbps\t3000\t=cmd');
  assert.equal(computeBulkStatuses([b], [])[0].status, 'error');
  assert.equal(b.area, 'cmd');
});

test('fix 8: CNIC and phone labels stay out of the name/area; 0 Mbps is no package', () => {
  const p = parseFreeLine('ALI 35202-1234567-1 15MBPS 3000');
  assert.equal(p.name, 'ALI');
  assert.equal(parseCustomerList('ALI, 15MBPS, 3000, WhatsApp: 03001234567').rows[0].area, '');
  assert.equal(parseCustomerList('ALI, 0MBPS, 3000').rows[0].packageLabel, '');
  assert.equal(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t0Mbps\t3000')[0].packageLabel, '');
  assert.equal(parseCustomerList('ALI, 15MBPS, 3 000').rows[0].area, '');
  assert.equal(parseCustomerList('ALI, 15MBPS, Rs.3,000/-').rows[0].area, '');
});

test('fix 9: editing the package moves a package-derived fee, keeps a typed fee', () => {
  const [row] = parseCustomerList('ALI, 15MBPS').rows;
  assert.equal(row.fee, 3000);
  assert.equal(updateRowPackage(row, '5Mbps / 150GB').fee, 1500);
  const [typed] = parseCustomerList('ALI, 15MBPS, 2800').rows;
  assert.equal(updateRowPackage(typed, '5Mbps / 150GB').fee, 2800);
});

test('fix 10: one bad row no longer loses the whole core import batch', () => {
  const res = importCustomers(createInitialState([]), [
    { name: 'ALI', phone: '', area: '', packageLabel: '15 Mbps', fee: 3000, included: true, line: 1 },
    { name: '', phone: '', area: '', packageLabel: '15 Mbps', fee: 3000, included: true, line: 2 },
    { name: 'BILAL', phone: '', area: '', packageLabel: '15 Mbps', fee: -5, included: true, line: 3 },
    { name: 'SAIM', phone: '', area: '', packageLabel: '15 Mbps', fee: 1500, included: true, line: 4 }
  ]);
  assert.equal(res.added, 2);
  assert.deepEqual(res.failed.map(f => f.line), [2, 3]);
  assert.deepEqual(res.nextState.customers.map(c => c.name), ['ALI', 'SAIM']);
});

test('fix 11: Connection ID 0 / over-long previews as no ID, matching the commit', () => {
  for (const id of ['0', '999999999999999999', '-5', '101.5']) {
    const [b] = bulk(`${BULK_HEAD}${id}\tALI\t03001234567\t15Mbps\t3000\tX`);
    assert.equal(b.connectionId, null, id);
  }
  assert.equal(bulk(`${BULK_HEAD}0101\tALI\t03001234567\t15Mbps\t3000\tX`)[0].connectionId, 101);
  const res = importBulkCustomers(createInitialState([]),
    computeBulkStatuses(bulk(`${BULK_HEAD}0\tALI\t03001234567\t15Mbps\t3000\tX`), []));
  assert.equal(res.added, 1);
  assert.equal(res.nextState.customers[0].customerNumber, 1);
});

test('fix 12: an enrich-none row does not claim the customer against a later fill row', () => {
  const customer = [{ id: 'c1', customerNumber: 101, name: 'ALI', phone: '', mohalla: 'X', packageSpeed: '15Mbps', monthlySellingAmount: 3000, archived: false }];
  const rows = computeBulkStatusesWithEnrich(bulk(
    BULK_HEAD + '101\tALI\t\t15Mbps\t3000\tX\n101\tALI\t03001234567\t15Mbps\t3000\tX'), customer, { enrich: true });
  assert.equal(rows[0].status, 'enrich-none');
  assert.equal(rows[1].status, 'enrich');
  assert.equal(rows[1].enrich.phone, 'fill');
});

test('fix 13: undo never rewinds nextCustomerNumber to NaN', () => {
  const res = undoImport({ customers: [{ id: 'a', bills: [] }], nextCustomerNumber: 6 }, ['a']);
  assert.equal(res.removed, 1);
  assert.equal(res.nextState.nextCustomerNumber, 6);
});

test('fix 14: TB data converts the same in both importers', () => {
  assert.equal(parseFreeLine('ALI 15MBPS 1TB 3000').dataGb, 1000);
  assert.equal(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps / 1TB\t3000')[0].packageLabel, '15 Mbps / 1000GB');
});

test('fix 15: UI guards — double-submit, zero-ready import button, fee/phone edit cleanup', () => {
  const ui = readFileSync(new URL('../customer-import.js', import.meta.url), 'utf8');
  assert.match(ui, /let adding = false;/);
  assert.match(ui, /if \(adding\) return;/);
  assert.match(ui, /file\.size > 5 \* 1024 \* 1024/);
  assert.match(ui, /feeInvalid: raw !== '' && !valid/);
  assert.match(ui, /phone: normPhone\(e\.target\.value\)/);
  const bulkUi = readFileSync(new URL('../bulk-customer-import.js', import.meta.url), 'utf8');
  assert.match(bulkUi, /importBtn\.disabled = !sum\.ready/);
  assert.match(bulkUi, /if \(adding\) return;/);
});
