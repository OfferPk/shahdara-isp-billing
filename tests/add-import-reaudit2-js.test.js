import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../core.js';
import {
  parseFreeLine, parseCustomerList, parseFeeCell, computeStatuses, updateRowPackage, matchPackage
} from '../customer-import-core.js';
import {
  parseBulkImportText, computeBulkStatuses, computeBulkStatusesWithEnrich, importBulkCustomers
} from '../bulk-customer-import.js';
import { readPdfText } from '../customer-import.js';

const bulkRow = (o = {}) => ({
  name: 'Pattern Fake', phone: '+923001234567', phoneRaw: '03001234567',
  fee: 3000, line: 1, connectionId: 101, packageLabel: '5 Mbps', area: 'Barrian', ...o
});

test('1 bracket-wrapped phone leaves no bracket in name or area', () => {
  for (const s of ['Pattern Fake [0300-1234567] 5Mbps 3000', 'Pattern Fake {03001234567} 5Mbps 3000']) {
    const p = parseFreeLine(s);
    assert.equal(p.name, 'Pattern Fake'); assert.equal(p.area, ''); assert.equal(p.phone, '03001234567');
  }
});
test('2 dotted and grouped phones parse', () => {
  for (const s of ['Pattern Fake 0300.1234567 5Mbps 3000', 'Pattern Fake 0300 123 4567 5Mbps 3000', 'Pattern Fake 0300-123-4567 5Mbps 3000']) {
    const p = parseFreeLine(s);
    assert.equal(p.phone, '03001234567'); assert.equal(p.name, 'Pattern Fake'); assert.equal(p.fee, 3000);
  }
});
test('3 +92 parenthesised phone parses, fee stays', () => {
  const p = parseFreeLine('Pattern Fake +92 (300) 1234567 5Mbps 3000');
  assert.equal(p.phone, '03001234567'); assert.equal(p.fee, 3000); assert.equal(p.feeInvalid, false);
});
test('4 Rs.3,000/- is a fee, not a marked zero', () => {
  const p = parseFreeLine('Pattern Fake 5Mbps Rs.3,000/-');
  assert.equal(p.fee, 3000); assert.equal(p.feeInvalid, false); assert.equal(p.area, '');
});
test('5 field labels and fee suffixes never become the area', () => {
  assert.equal(parseFreeLine('Pattern Fake 5 Mbps fee: 3000 area: Barrian').area, 'Barrian');
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 rupees only').area, '');
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 per month').area, '');
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 WhatsApp 03001234567').area, '');
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 tel:03001234567').area, '');
});
test('6 numbered list prefix is not part of the name', () => {
  assert.equal(parseFreeLine('1. Pattern Fake 5Mbps 3000').name, 'Pattern Fake');
  assert.equal(parseFreeLine('2) Pattern Fake 5Mbps 3000').name, 'Pattern Fake');
});
test('7 quoted name unwraps in a free line', () => {
  assert.equal(parseFreeLine('"Pattern Fake", 5Mbps, 3000').name, 'Pattern Fake');
  assert.equal(parseFreeLine("'Pattern Fake', 5Mbps, 3000").name, 'Pattern Fake');
});
test('8 bracketed area unwraps', () => {
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 (Barrian)').area, 'Barrian');
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3000 [Barrian]').area, 'Barrian');
});
test('9 extra-digit +92 number is a phone error, not swallowed as CNIC', () => {
  const p = parseFreeLine('Pattern Fake 5Mbps 3000 +9230012345678');
  assert.equal(p.phone, ''); assert.equal(p.phoneInvalid, true); assert.equal(p.fee, 3000);
});
test('10 register hash number never steals the fee', () => {
  const p = parseFreeLine('Pattern Fake 5Mbps 3000 #101');
  assert.equal(p.fee, 3000); assert.equal(p.area, '');
});
test('11 snake_case headers map in the free importer', () => {
  const [r] = parseCustomerList('customer_name,package_name,monthly_fee,phone_number,area_name\nPattern Fake,5Mbps,3000,03001234567,Barrian').rows;
  assert.equal(r.packageLabel, '5 Mbps'); assert.equal(r.area, 'Barrian'); assert.equal(r.phone, '03001234567');
});
test('12 Speed (Mbps) header maps the package column', () => {
  const [r] = parseCustomerList('Name,Speed (Mbps),Fee (PKR),WhatsApp,Mohalla\nPattern Fake,5,3000,03001234567,Barrian').rows;
  assert.equal(r.packageLabel, '5 Mbps'); assert.equal(r.area, 'Barrian');
});
test('13 placeholder and compound package labels are no package', () => {
  assert.equal(parseCustomerList('Name,Package,Fee\nPattern Fake,unknown,3000').rows[0].packageLabel, '');
  assert.equal(parseCustomerList('Name,Package,Fee\nPattern Fake,N/A,3000').rows[0].packageLabel, '');
  assert.equal(matchPackage({ raw: 'unknown / not set', fee: 3000 }).packageLabel, '');
  assert.equal(updateRowPackage({ fee: 3000, feeFromPackage: false }, 'N/A - not set').packageLabel, '');
  assert.equal(parseBulkImportText('101,Pattern Fake,03001234567,unknown,3000,Barrian').rows[0].packageLabel, '');
});
test('14 fee cell wrappers, suffixes and k shorthand parse', () => {
  assert.equal(parseFeeCell('(3000)').fee, 3000);
  assert.equal(parseFeeCell('[Rs 3000]').fee, 3000);
  assert.equal(parseFeeCell('3000/month').fee, 3000);
  assert.equal(parseFeeCell('3000 only').fee, 3000);
  assert.equal(parseFeeCell('3k').fee, 3000);
  assert.equal(parseFeeCell('3.5k').fee, 3500);
  assert.equal(parseFreeLine('Pattern Fake 5Mbps 3k').fee, 3000);
});
test('15 headerless bulk register id spellings keep the row shape', () => {
  for (const first of ['101.0', '#101', '+101']) {
    const [r] = parseBulkImportText(`${first},Pattern Fake,03001234567,5Mbps,3000,Barrian`).rows;
    assert.equal(r.connectionId, 101); assert.equal(r.name, 'Pattern Fake'); assert.equal(r.fee, 3000);
  }
});
test('16 snake_case headers map in the bulk wizard', () => {
  const [r] = parseBulkImportText('customer_id,customer_name,phone_number,package_name,monthly_fee,area_name\n101,Pattern Fake,03001234567,5Mbps,3000,Barrian').rows;
  assert.equal(r.connectionId, 101); assert.equal(r.packageLabel, '5 Mbps'); assert.equal(r.area, 'Barrian');
});
test('17 text-restored include never ticks or unticks a bulk row', () => {
  assert.equal(computeBulkStatuses([bulkRow({ include: 'false' })], [])[0].included, true);
  assert.equal(computeBulkStatuses([bulkRow({ include: 'false', fee: null })], [])[0].included, false);
  const existing = [{ id: 'x', name: 'Pattern Fake', phone: '', customerNumber: 101, mohalla: 'Barrian' }];
  assert.equal(computeBulkStatusesWithEnrich([bulkRow({ include: 'false' })], existing, { enrich: true })[0].included, true);
});
test('18 absurd fee is an error row in both importers, never ok', () => {
  assert.equal(computeStatuses([{ name: 'Pattern Fake', phone: '', fee: 9999999, line: 1 }], [])[0].status, 'error');
  const [r] = computeBulkStatuses([bulkRow({ fee: 9999999 })], []);
  assert.equal(r.status, 'error'); assert.equal(r.included, false);
});
test('19 bulk import fee: grouped string bills, boolean refuses', () => {
  const grouped = importBulkCustomers(createInitialState(), [bulkRow({ fee: '3,000', included: true })]);
  assert.equal(grouped.added, 1);
  assert.equal(grouped.nextState.customers.at(-1).monthlySellingAmount, 3000);
  const bool = importBulkCustomers(createInitialState(), [bulkRow({ fee: true, included: true })]);
  assert.equal(bool.added, 0); assert.equal(bool.failed.length, 1);
});
test('20 PDF item containing a comma stays one cell', async () => {
  const text = await readPdfText(
    { arrayBuffer: async () => new ArrayBuffer(8) },
    { importer: async () => ({ GlobalWorkerOptions: {}, getDocument: () => ({ promise: {
      numPages: 1,
      getPage: async () => ({ getTextContent: async () => ({ items: [
        { str: 'Pattern, Fake', transform: [1, 0, 0, 1, 10, 100] },
        { str: '5Mbps', transform: [1, 0, 0, 1, 100, 100] },
        { str: '3000', transform: [1, 0, 0, 1, 150, 100] }
      ] }) })
    } }) }) }
  );
  assert.equal(text, '"Pattern, Fake", 5Mbps, 3000');
  assert.equal(parseCustomerList(text).rows[0].name, 'Pattern, Fake');
});
