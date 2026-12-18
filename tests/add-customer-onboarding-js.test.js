// Add Customer onboarding JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePrivateRosterJson, parsePrivateRosterCsv, parsePrivateRoster,
  importPrivateRoster, incompleteCustomers, applyBulkSetup
} from '../bulk-onboarding-grid.js';
import { createInitialState, addCustomer } from '../core.js';

const REF = new Date('2026-10-15T12:00:00Z');
const entry = (over = {}) => ({ name: 'Fake One', mohalla: 'Bani', free: false, phone: '', package: null, nameUrdu: '', connectionDate: '', ...over });

test('fee: Urdu digits preserved, invalid fee skips instead of catalogue substitution', () => {
  const ok = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', package: '15Mbps Unlimited', fee: '۲۵۰۰' }]));
  assert.equal(ok.entries[0].package.fee, 2500);
  for (const fee of ['abc', '-500', '=3000', '99999999', '0', '0.40']) {
    const r = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', package: '15Mbps Unlimited', fee }]));
    assert.equal(r.entries.length, 0, fee);
    assert.match(r.skipped[0].reason, /Invalid fee/);
  }
});

test('fee: paisa rounds and semicolon decimal comma is not x100', () => {
  assert.equal(parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', fee: '3000.50' }])).entries[0].package.fee, 3001);
  const semi = parsePrivateRosterCsv('Name;Phone;Package;Fee;Mohalla\nFake One;03001234567;15Mbps Unlimited;3000,50;Bani');
  assert.equal(semi.entries[0].package.fee, 3001);
});

test('BOM JSON parses with and without extension', () => {
  assert.equal(parsePrivateRoster('\uFEFF[{"name":"Fake One"}]', '').entries.length, 1);
  assert.equal(parsePrivateRoster('\uFEFF[{"name":"Fake One"}]', 'r.json').entries.length, 1);
});

test('CSV: Urdu headers map, header row is not a customer', () => {
  const r = parsePrivateRosterCsv('نام,موبائل,فیس,محلہ\nFake One,03001234567,3000,Bani');
  assert.equal(r.skipped.length, 0);
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].mohalla, 'Bani');
  assert.equal(r.entries[0].package.fee, 3000);
});

test('CSV packageId header and case-insensitive package id', () => {
  const r = parsePrivateRosterCsv('Name,Phone,PackageId,Fee\nFake One,03001234567,15MBPS-UNLIMITED,3000');
  assert.equal(r.entries[0].package.packageId, '15mbps-unlimited');
  const j = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', packageId: '15MBPS-UNLIMITED' }]));
  assert.equal(j.entries[0].package.fee, 3000);
});

test('formula cells: name skipped, mohalla/urdu defused', () => {
  const r = parsePrivateRosterCsv('Name,Phone,Mohalla\n=2+5,03001234567,=cmd');
  assert.equal(r.entries.length, 0);
  assert.match(r.skipped[0].reason, /formula/);
  const j = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', mohalla: '@SUM(A1)', nameUrdu: '=x' }]));
  assert.equal(j.entries[0].mohalla, 'SUM(A1)');
  assert.equal(j.entries[0].nameUrdu, 'x');
});

test('CSV quoted multiline cell stays one row', () => {
  const r = parsePrivateRosterCsv('Name,Phone,Mohalla\n"Fake\nOne",03001234567,Bani\nFake Two,03007654321,Bani');
  assert.deepEqual(r.entries.map(e => e.name), ['Fake One', 'Fake Two']);
});

test('non-mobile phone is reported, never silently dropped; Urdu free flags', () => {
  for (const phone of ['04235712345', '+442071234567']) {
    const r = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', phone }]));
    assert.equal(r.entries.length, 0, phone);
    assert.match(r.skipped[0].reason, /Invalid phone/);
  }
  const f = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', free: 'مفت' }, { name: 'Fake Two', free: 'ہاں' }]));
  assert.deepEqual(f.entries.map(e => e.free), [true, true]);
});

test('connection date: invalid skips, valid (Urdu digits) lands on record', () => {
  const bad = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', connectionDate: '2026-02-31' }]));
  assert.equal(bad.entries.length, 0);
  assert.match(bad.skipped[0].reason, /Invalid connection date/);
  const ok = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', connectionDate: '۲۰۲۶-۱۰-۰۱', package: '15Mbps Unlimited' }]));
  assert.equal(ok.entries[0].connectionDate, '2026-10-01');
  const r = importPrivateRoster(createInitialState([]), ok.entries, { referenceDate: REF });
  assert.equal(r.added, 1);
  assert.equal(r.nextState.customers[0].connectionDate, '2026-10-01');
});

test('package text: speed form resolves, zero/garbage without fee skips', () => {
  const ok = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', package: '15 Mbps' }]));
  assert.equal(ok.entries[0].package.packageId, '15mbps-unlimited');
  for (const pkg of ['0 Mbps', 'xyz']) {
    const r = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', package: pkg }]));
    assert.equal(r.entries.length, 0, pkg);
    assert.match(r.skipped[0].reason, /Unknown package/);
  }
});

test('import: duplicate phone in file and against existing customer never duplicates', () => {
  const parsed = parsePrivateRosterCsv('Name,Phone,Mohalla\nFake One,03001234567,Bani\nFake One,03001234567,Bani\nFake Two,03001234567,Bani');
  const r = importPrivateRoster(createInitialState([]), parsed.entries, { referenceDate: REF });
  assert.equal(r.added, 1);
  assert.equal(r.failed.length, 2);
  assert.equal(r.added + r.alreadyPresent + r.failed.length, 3);
  const st = addCustomer(createInitialState([]), 'Existing Fake', REF, { phone: '+923001234567', mohalla: 'Bani' });
  const r2 = importPrivateRoster(st, [entry({ name: 'New Fake', phone: '+923001234567' })], { referenceDate: REF });
  assert.equal(r2.added, 0);
  assert.match(r2.failed[0].error, /Duplicate phone/);
});

test('import: plan failure rolls the whole row back and counts add up', () => {
  for (const fee of [-5, 99999999, 0.4]) {
    const r = importPrivateRoster(createInitialState([]),
      [entry({ package: { packageId: null, packageLabel: 'Custom', fee } })], { referenceDate: REF });
    assert.equal(r.added, 0);
    assert.equal(r.nextState.customers.length, 0);
    assert.equal(r.added + r.alreadyPresent + r.failed.length, 1);
  }
});

test('import: malformed entries and bad reference date fail cleanly, no throw', () => {
  const r = importPrivateRoster(createInitialState([]), [null, { name: 123 }], { referenceDate: REF });
  assert.equal(r.added, 0);
  assert.equal(r.failed.length, 2);
  const bad = importPrivateRoster(createInitialState([]), [entry()], { referenceDate: new Date('bogus') });
  assert.match(bad.failed[0].error, /Invalid reference date/);
});

test('bulk save: unknown package leaves phone untouched (no partial save)', () => {
  const st = addCustomer(createInitialState([]), 'Bulk Fake', REF, { mohalla: 'Bani' });
  const r = applyBulkSetup(st, [{ customerId: st.customers[0].id, phone: '03001234567', packageId: 'nope' }], { referenceDate: REF });
  assert.equal(r.failed.length, 1);
  assert.equal(r.nextState.customers[0].phone || '', '');
});

test('bulk save: free + stale package id skips package, phone still completes', () => {
  const st = addCustomer(createInitialState([]), 'Free Fake', REF, { mohalla: 'Bani', isFreeConnection: true });
  const r = applyBulkSetup(st, [{ customerId: st.customers[0].id, phone: '03001234567', packageId: 'nope' }], { referenceDate: REF });
  assert.equal(r.failed.length, 0);
  assert.equal(r.updated[0].freePackageSkipped, true);
  assert.equal(r.nextState.customers[0].phone, '+923001234567');
});

test('bulk save: duplicate edits merge once; Urdu phone digits accepted', () => {
  const st = addCustomer(createInitialState([]), 'Bulk Fake', REF, { mohalla: 'Bani' });
  const id = st.customers[0].id;
  const r = applyBulkSetup(st, [
    { customerId: id, phone: '03001234567', packageId: '' },
    { customerId: id, phone: '۰۳۰۰۷۶۵۴۳۲۱', packageId: '15MBPS-UNLIMITED' }
  ], { referenceDate: REF });
  assert.equal(r.updated.length, 1);
  assert.equal(r.nextState.customers[0].phone, '+923007654321');
  assert.equal(r.nextState.customers[0].packageSpeed, '15Mbps Unlimited');
});

test('bulk save: null state and bad date report cleanly', () => {
  assert.match(applyBulkSetup(null, [{ customerId: 'x', phone: '03001234567' }]).failed[0].error, /No customer state/);
  const st = addCustomer(createInitialState([]), 'Bulk Fake', REF, { mohalla: 'Bani' });
  const r = applyBulkSetup(st, [{ customerId: st.customers[0].id, phone: '03001234567' }], { referenceDate: new Date('bogus') });
  assert.match(r.failed[0].error, /Invalid reference date/);
});

test('incomplete sort: numeric customer numbers, missing last', () => {
  const rows = incompleteCustomers([
    { id: 'a', customerNumber: '10', name: 'A' },
    { id: 'b', customerNumber: 2, name: 'B' },
    { id: 'c', name: 'C' }
  ]);
  assert.deepEqual(rows.map(c => c.id), ['b', 'a', 'c']);
});
