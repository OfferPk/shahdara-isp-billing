import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, addCustomer } from '../core.js';
import {
  parseCustomerList, parseFreeLine, parseFeeCell, computeStatuses, importCustomers
} from '../customer-import-core.js';
import {
  parseBulkImportText, computeBulkStatuses, computeBulkStatusesWithEnrich,
  importBulkCustomers, importBulkCustomersWithEnrich
} from '../bulk-customer-import.js';
import {
  parsePrivateRosterCsv, parsePrivateRosterJson, importPrivateRoster, applyBulkSetup
} from '../bulk-onboarding-grid.js';

const bulk = text => parseBulkImportText(text).rows;
const BULK_HEAD = 'Connection ID\tName\tPhone\tPackage\tFee\tArea\n';
const REF = new Date('2026-12-19T00:00:00Z');

test('fix 1: sub-rupee and cap-overflow fees are invalid, never silent zero/over-cap', () => {
  assert.deepEqual(parseFeeCell('0.4'), { fee: null, invalid: true });
  assert.deepEqual(parseFeeCell('999999.6'), { fee: null, invalid: true });
  assert.equal(parseFeeCell('0.5').fee, 1);
  const [b] = bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t0.4');
  assert.equal(computeBulkStatuses([b], [])[0].status, 'error');
  const core = importCustomers(createInitialState([]),
    [{ name: 'ALI', phone: '', area: '', packageLabel: '15 Mbps', fee: 0.4, included: true, line: 1 }]);
  assert.equal(core.added, 0);
  assert.equal(core.failed.length, 1);
  const wiz = importBulkCustomers(createInitialState([]),
    [{ name: 'ALI', phone: '', area: '', address: '', urduName: '', connectionId: null, packageLabel: '15 Mbps', fee: 0.4, included: true, line: 1 }]);
  assert.equal(wiz.added, 0);
  assert.equal(wiz.failed.length, 1);
});

test('fix 2: spaced grouped fee cells parse like the free-line form', () => {
  assert.equal(parseFeeCell('3 000').fee, 3000);
  assert.equal(parseFeeCell('Rs 12 500').fee, 12500);
  assert.equal(bulk('Name\tPhone\tPackage\tFee\nALI\t03001234567\t15Mbps\t3 000')[0].fee, 3000);
  assert.equal(parsePrivateRosterCsv('Name,Phone,Package,Fee,Mohalla\nALI,03001234567,15Mbps,3 000,X').entries[0].package.fee, 3000);
});

test('fix 3: a marked zero fee is typed-but-wrong, not replaced by package price', () => {
  for (const line of ['ALI, 15MBPS, Rs 0', 'ALI, 15MBPS, 0/-', 'ALI, 15MBPS, PKR 0.00']) {
    const [row] = parseCustomerList(line).rows;
    assert.equal(row.fee, null, line);
    assert.equal(row.feeInvalid, true, line);
    assert.equal(computeStatuses([row], [])[0].status, 'error', line);
  }
  assert.equal(parseCustomerList('ALI, 15MBPS, Rs 3000').rows[0].fee, 3000);
});

test('fix 4: a phone-shaped token one digit off is a phone error, not a fee error', () => {
  for (const phone of ['0300123456', '030012345678']) {
    const p = parseFreeLine(`ALI ${phone} 15MBPS 3000`);
    assert.equal(p.phoneInvalid, true, phone);
    assert.equal(p.feeInvalid, false, phone);
    assert.equal(p.fee, 3000, phone);
    assert.equal(p.area, '', phone);
    const [row] = parseCustomerList(`ALI, ${phone}, 15MBPS, 3000`).rows;
    const [status] = computeStatuses([row], []);
    assert.equal(status.status, 'error', phone);
    assert.match(status.detail, /Phone/, phone);
  }
  assert.equal(parseFreeLine('ALI 03001234567 15MBPS 3000').phoneInvalid, false);
});

test('fix 5: core import defuses formula area cells like the bulk wizard', () => {
  assert.equal(parseCustomerList('ALI, 15MBPS, 3000, =cmd').rows[0].area, 'cmd');
  assert.equal(parseCustomerList('Name,Package,Fee,Area\nALI,15Mbps,3000,@cmd').rows[0].area, 'cmd');
});

test('fix 6: WhatsApp Number / Connection Speed / Monthly Charges / Area-Mohalla headers map in all importers', () => {
  const [core] = parseCustomerList(
    'Name,Connection Speed,Monthly Charges,WhatsApp Number,Area / Mohalla\nALI,15Mbps,3000,03001234567,X').rows;
  assert.equal(core.fee, 3000);
  assert.equal(core.phone, '03001234567');
  assert.equal(core.area, 'X');
  const [wiz] = bulk('Name\tWhatsApp Number\tPackage (Mbps)\tMonthly Charges\tArea / Mohalla\nALI\t03001234567\t15Mbps\t3000\tX');
  assert.equal(wiz.phone, '+923001234567');
  assert.equal(wiz.fee, 3000);
  assert.equal(wiz.area, 'X');
  const roster = parsePrivateRosterCsv(
    'Name,WhatsApp Number,Connection Speed,Monthly Charges,Area / Mohalla\nALI,03001234567,15Mbps,3000,X');
  assert.equal(roster.entries.length, 1);
  assert.equal(roster.entries[0].phone, '+923001234567');
  assert.equal(roster.entries[0].mohalla, 'X');
});

test('fix 7: a phone/area-only header row is shown as an error row, not dropped', () => {
  const { rows } = parseCustomerList('Name,Package,Fee,Phone,Area\n,,,03001234567,\n,,,,X\nALI,15Mbps,3000,,');
  assert.equal(rows.length, 3);
  assert.equal(computeStatuses(rows, [])[0].status, 'error');
  assert.equal(rows[2].name, 'ALI');
});

test('fix 8: delimiter is counted on the first line, not flipped by later cells', () => {
  const pipe = parseBulkImportText('Name|Phone|Package|Fee|Area, Mohalla\nALI|03001234567|15Mbps|3000|X');
  assert.equal(pipe.delimiter, '|');
  assert.equal(pipe.rows[0].phone, '+923001234567');
  const comma = parseBulkImportText('Name,Phone,Package,Fee,Address\nALI,03001234567,15Mbps,3000,House\t5');
  assert.equal(comma.delimiter, ',');
  assert.equal(comma.rows[0].name, 'ALI');
  assert.equal(comma.rows[0].fee, 3000);
});

test('fix 9: enrich never re-examines a row that also has a bad fee or formula name', () => {
  const customer = [{ id: 'c1', customerNumber: 101, name: 'ALI', phone: '', mohalla: 'X', packageSpeed: '15Mbps Unlimited', monthlySellingAmount: 3000, archived: false }];
  const badFee = computeBulkStatusesWithEnrich(
    bulk(BULK_HEAD + '101\tALI\tbad-phone\t15Mbps\t=3000\tX'), customer, { enrich: true });
  assert.equal(badFee[0].status, 'error');
  const formula = computeBulkStatusesWithEnrich(
    bulk(BULK_HEAD + '101\t=ALI\tbad-phone\t15Mbps\t3000\tX'), customer, { enrich: true });
  assert.equal(formula[0].status, 'error');
});

test('fix 10: an unticked enrich row does not claim the customer against a later row', () => {
  const customer = [{ id: 'c1', customerNumber: 101, name: 'ALI', phone: '', mohalla: 'X', packageSpeed: '15Mbps Unlimited', monthlySellingAmount: 3000, archived: false }];
  const rows = bulk(BULK_HEAD + '101\tALI\t03001234567\t15Mbps\t3000\tX\n101\tALI\t03219998877\t15Mbps\t3000\tX');
  rows[0].include = false;
  const statuses = computeBulkStatusesWithEnrich(rows, customer, { enrich: true });
  assert.equal(statuses[0].status, 'enrich');
  assert.equal(statuses[0].included, false);
  assert.equal(statuses[1].status, 'enrich');
  assert.equal(statuses[1].included, true);
});

test('fix 11: two ticked enrich rows for one customer apply (and bill) once', () => {
  let state = addCustomer(createInitialState([]), 'ALI', REF, { phone: '03001234567', mohalla: 'X' });
  const id = state.customers[0].id;
  const row = line => ({
    status: 'enrich', included: true, line, name: 'ALI', phone: '+923001234567',
    packageLabel: '15Mbps Unlimited', fee: 3000,
    enrich: { customerId: id, customerNumber: 1, phone: 'kept', package: 'fill' }
  });
  const res = importBulkCustomersWithEnrich(state, [row(1), row(2)], { referenceDate: REF });
  assert.equal(res.enrichedPackages, 1);
  assert.equal(res.enrichedCustomers, 1);
  assert.equal(res.billed, 1);
});

test('fix 12: dialog to-add count excludes enrich rows (no double count)', () => {
  const ui = readFileSync(new URL('../bulk-customer-import.js', import.meta.url), 'utf8');
  assert.match(ui, /const toAdd = list\.filter\(r => r\.included && r\.status !== 'enrich'\)\.length;/);
  assert.match(ui, /<strong>\$\{toAdd\}<\/strong> \$\{t\('bci_to_add'\)\}/);
});

test('fix 13: pipe-delimited private roster CSV parses', () => {
  const roster = parsePrivateRosterCsv('Name|Phone|Package|Fee|Mohalla\nALI|03001234567|15Mbps|3000|X');
  assert.equal(roster.entries.length, 1);
  assert.equal(roster.entries[0].package.fee, 3000);
  assert.equal(roster.entries[0].mohalla, 'X');
});

test('fix 14: haan / Urdu jee / free-connection free flags are honoured', () => {
  for (const free of ['haan', 'جی', 'Free Connection']) {
    const parsed = parsePrivateRosterJson(JSON.stringify([{ name: 'ALI', mohalla: 'X', free }]));
    assert.equal(parsed.entries[0].free, true, free);
  }
});

test('fix 15: direct roster entries get formula/phone/free guards, not just parsed ones', () => {
  const res = importPrivateRoster(createInitialState([]), [
    { name: '=ALI', mohalla: 'X' },
    { name: 'BILAL', phone: '123', mohalla: 'X' },
    { name: 'SAIM', phone: '03001234567', mohalla: '=cmd', free: 'yes', package: { packageId: null, packageLabel: '15Mbps Unlimited', fee: 3000 } }
  ], { referenceDate: REF });
  assert.equal(res.added, 1);
  assert.equal(res.failed.length, 2);
  const [customer] = res.nextState.customers;
  assert.equal(customer.isFreeConnection, true);
  assert.equal(customer.mohalla, 'cmd');
  assert.equal(customer.phone, '+923001234567');
  assert.ok(!customer.monthlySellingAmount);
});

test('fix 16: bulk setup cannot complete a phone that duplicates another customer', () => {
  let state = addCustomer(createInitialState([]), 'ALI', REF, { phone: '+923001234567', mohalla: 'X' });
  state = addCustomer(state, 'BILAL', REF, { mohalla: 'X' });
  const bilal = state.customers[1];
  const clash = applyBulkSetup(state, [{ customerId: bilal.id, phone: '03001234567', packageId: '' }], { referenceDate: REF });
  assert.equal(clash.failed.length, 1);
  assert.match(clash.failed[0].error, /Duplicate phone/);
  assert.ok(!clash.nextState.customers[1].phone);
  state = addCustomer(state, 'SAIM', REF, { mohalla: 'X' });
  const batch = applyBulkSetup(state, [
    { customerId: state.customers[1].id, phone: '03219998877', packageId: '' },
    { customerId: state.customers[2].id, phone: '+923219998877', packageId: '' }
  ], { referenceDate: REF });
  assert.equal(batch.updated.length, 1);
  assert.equal(batch.failed.length, 1);
});

test('fix 17: bulk setup Save never reprices a custom amount back to catalogue', () => {
  let state = addCustomer(createInitialState([]), 'ALI', REF, { mohalla: 'X' });
  state = { ...state, customers: state.customers.map(c => ({ ...c, packageSpeed: '15Mbps Unlimited', monthlySellingAmount: 2800 })) };
  const id = state.customers[0].id;
  const kept = applyBulkSetup(state, [{ customerId: id, phone: '', packageId: '15mbps-unlimited' }], { referenceDate: REF });
  assert.equal(kept.unchanged.length, 1);
  assert.equal(kept.nextState.customers[0].monthlySellingAmount, 2800);
  const zeroed = { ...state, customers: state.customers.map(c => ({ ...c, monthlySellingAmount: 0 })) };
  const filled = applyBulkSetup(zeroed, [{ customerId: id, phone: '', packageId: '15mbps-unlimited' }], { referenceDate: REF });
  assert.equal(filled.updated.length, 1);
  assert.equal(filled.nextState.customers[0].monthlySellingAmount, 3000);
});

test('fix 18: headerless three-cell ID/name/phone paste keeps the Connection ID', () => {
  const [row] = bulk('101,ALI,03001234567');
  assert.equal(row.connectionId, 101);
  assert.equal(row.name, 'ALI');
  assert.equal(row.phone, '+923001234567');
  const [named] = bulk('ALI,03001234567,15Mbps');
  assert.equal(named.name, 'ALI');
  assert.equal(named.connectionId, null);
});
