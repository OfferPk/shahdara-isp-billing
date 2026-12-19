import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inspectBackupFileHeader, mapCustomerCsvHeaders, normalizeImportPhone,
  normalizeImportCnic, normalizeImportAmount, parseCustomerCsvImport
} from '../qa-backup-csv-import.js';

const hdr = (o) => JSON.stringify({ format: 'shahdara-isp-billing-backup', formatVersion: 1, state: { customers: [{ id: 'c1' }] }, ...o });
const enc = (o) => JSON.stringify({ format: 'shahdara-isp-billing-encrypted-backup', formatVersion: 1, ...o });
const csv = (rows, existing = { customers: [], nextCustomerNumber: 1 }) => parseCustomerCsvImport(rows, existing);

test('qa1 format tag case/trim folds', () => {
  assert.equal(inspectBackupFileHeader(hdr({ format: ' Shahdara-ISP-Billing-Backup ' })).valid, true);
});
test('qa2 Urdu-digit version 2 is newer, refused', () => {
  const r = inspectBackupFileHeader(hdr({ formatVersion: '۲' }));
  assert.equal(r.valid, false); assert.match(r.error, /newer/);
});
test('qa3 junk version bool/fraction/0/placeholder invalid', () => {
  for (const v of [true, 1.5, 0, 'version', null]) {
    assert.equal(inspectBackupFileHeader(hdr({ formatVersion: v })).valid, false, String(v));
  }
});
test('qa4 missing version is legacy, valid like preview', () => {
  const o = JSON.parse(hdr({})); delete o.formatVersion;
  assert.equal(inspectBackupFileHeader(JSON.stringify(o)).valid, true);
});
test('qa5 encrypted junk version invalid, format folds, Urdu newer refuses', () => {
  for (const v of ['junk', 0, true, 1.5]) assert.equal(inspectBackupFileHeader(enc({ formatVersion: v })).valid, false, String(v));
  assert.equal(inspectBackupFileHeader(enc({ format: ' Shahdara-ISP-Billing-Encrypted-Backup ' })).valid, true);
  assert.equal(inspectBackupFileHeader(enc({ formatVersion: '۲' })).valid, false);
});
test('qa6 header non-string cells do not throw', () => {
  assert.equal(mapCustomerCsvHeaders([123, null, 'Name']).name, 2);
});
test('qa7 header dash/underscore/space folds', () => {
  const m = mapCustomerCsvHeaders(['Customer-Name', 'Mobile_Number', 'Monthly  Rate']);
  assert.equal(m.name, 0); assert.equal(m.phone, 1); assert.equal(m.monthlySellingAmount, 2);
});
test('qa8 phone Urdu digits fold', () => {
  assert.equal(normalizeImportPhone('۰۳۰۰۱۲۳۴۵۶۷'), '03001234567');
});
test('qa9 phone 0092 and numeric input fold', () => {
  assert.equal(normalizeImportPhone('00923001234567'), '+923001234567');
  assert.equal(normalizeImportPhone(923001234567), '+923001234567');
});
test('qa10 CNIC Urdu digits fold', () => {
  assert.equal(normalizeImportCnic('۳۵۲۰۱۲۳۴۵۶۷۱۲'), '35201-2345671-2');
});
test('qa11 amount Urdu/comma/Rs suffix folds', () => {
  assert.equal(normalizeImportAmount('۱,۵۰۰'), 1500);
  assert.equal(normalizeImportAmount('1500 Rs'), 1500);
  assert.equal(normalizeImportAmount('Rs. 1,500/-'), 1500);
});
test('qa12 amount bool/hex refused, not money', () => {
  assert.equal(normalizeImportAmount(true), null);
  assert.equal(normalizeImportAmount('0x10'), null);
});
test('qa13 customer number strict whole digits, Urdu ok', () => {
  assert.equal(csv('Name,Customer #\nPattern A,1.5').rows[0].action, 'error');
  assert.equal(csv('Name,Customer #\nPattern A,A1').rows[0].action, 'error');
  assert.equal(csv('Name,Customer #\nPattern A,۷').rows[0].customerNumber, 7);
});
test('qa14 placeholder name is an error row', () => {
  for (const n of ['N/A', 'Name', 'Customer', 'unknown', '-']) {
    assert.equal(csv(`Name,Phone\n${n},03001234567`).rows[0].action, 'error', n);
  }
});
test('qa15 existing nameless/numeric-phone records do not throw', () => {
  const r = csv('Name,Phone\nPattern A,03001234567', {
    customers: [{ id: 'x', customerNumber: 1 }, { id: 'y', customerNumber: 2, name: 'Pattern B', phone: 3001234567 }],
    nextCustomerNumber: 3
  });
  assert.equal(r.rows.length, 1);
});
test('qa16 same phone/CNIC different name is conflict, not add', () => {
  assert.equal(csv('Name,Phone\nPattern B,03001234567', {
    customers: [{ id: 'x', customerNumber: 1, name: 'Pattern A', phone: '03001234567' }], nextCustomerNumber: 2
  }).rows[0].action, 'conflict');
  assert.equal(csv('Name,CNIC\nPattern B,35201-2345671-2', {
    customers: [{ id: 'x', customerNumber: 1, name: 'Pattern A', cnic: '3520123456712' }], nextCustomerNumber: 2
  }).rows[0].action, 'conflict');
});
test('qa17 invalid addedOn falls back, never stored raw', () => {
  const r = csv('Name,Added On\nPattern A,2026-13-40').rows[0];
  assert.match(r.addedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.notEqual(r.addedOn, '2026-13-40');
});
test('qa18 paused/suspended status is offline, not active', () => {
  assert.equal(csv('Name,Status\nPattern A,paused').rows[0].serviceStatus, 'offline');
  assert.equal(csv('Name,Status\nPattern A,suspended').rows[0].serviceStatus, 'offline');
});
test('qa19 Urdu-digit addedOn folds to ISO date', () => {
  assert.equal(csv('Name,Added On\nPattern A,۲۰۲۶-۰۱-۱۵').rows[0].addedOn, '2026-01-15');
});
test('qa20 in-file same phone duplicate is not added twice', () => {
  assert.notEqual(csv('Name,Phone\nPattern A,03001234567\nPattern B,03001234567').rows[1].action, 'add');
});
