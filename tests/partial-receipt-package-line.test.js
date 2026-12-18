// Partial payment receipt package line + dues badge (2026-12-17,
// owner report, pattern figures only): package price PKR 3,000,
// PKR 2,000 paid partial, PKR 1,000 remaining. The receipt's Urdu
// package line must stay the actual 3,000 package's line — it was
// selected by the amount paid, so a 2,000 partial printed the
// 2,000-price package's data line although the package never
// changed. Selection is by package identity now, for partial, full
// and over payments alike. The dues card keeps the remaining
// PKR 1,000 and badges "Partially Paid PKR 2,000/3,000".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState, addCustomer, saveBillMonth, addPayment } from '../core.js';
import { packageSuccessMessage, packageSuccessMessageForPackage } from '../package-success-message.js';
import { calculateTopDefaulters } from '../dashboard-top-defaulters.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';

test('receipt package line is the actual package, never the amount paid', () => {
  // The 3,000 package's line, whatever was collected against it.
  assert.equal(packageSuccessMessageForPackage('15Mbps Unlimited'), packageSuccessMessage(3000));
  assert.notEqual(packageSuccessMessageForPackage('15Mbps Unlimited'), packageSuccessMessage(2000));
  // A genuine 2,000 package still gets its own line.
  assert.equal(packageSuccessMessageForPackage('5Mbps / 200GB'), packageSuccessMessage(2000));
  // Unknown identity → no line, never an amount guess.
  assert.equal(packageSuccessMessageForPackage(''), null);
  assert.equal(packageSuccessMessageForPackage(undefined), null);
});

test('canvas receipt selects by packageLabel identity, not receipt.amount', () => {
  const src = fs.readFileSync(path.join(ROOT, 'nav-quick-collect.js'), 'utf8');
  assert.match(src, /packageSuccessMessageForPackage\(receipt\.packageLabel\)/);
  assert.doesNotMatch(src, /packageSuccessMessage\(receipt\.amount\)/);
  // The threaded label is the stored package identity first.
  assert.match(src, /billPackageByLabel\(imageCustomer\?\.packageSpeed\)\?\.label/);
});

test('dues: remaining 1,000 stays, partial figures badge 2,000/3,000', () => {
  const refDate = new Date('2026-12-17T12:00:00Z');
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Customer', refDate, { mohalla: 'Test Mohalla' });
  const c = state.customers[state.customers.length - 1];
  c.packageSpeed = '15Mbps Unlimited';
  state = saveBillMonth(state, c.id, { month: '2026-12', dueAmount: 3000, status: 'pending' }, refDate);
  state = addPayment(state, c.id, '2026-12', { amount: 2000, date: '2026-12-10', method: 'Cash' }, refDate);

  const { accounts: defaulters } = calculateTopDefaulters(state, { referenceDate: refDate, limit: null });
  const row = defaulters.find(d => d.id === c.id);
  assert.ok(row, 'partial payer stays on the dues list');
  assert.equal(row.totalOutstanding, 1000, 'remaining due unchanged');
  assert.equal(row.partialPaidAmount, 2000);
  assert.equal(row.partialTotalAmount, 3000);

  const src = fs.readFileSync(path.join(ROOT, 'dashboard-top-defaulters.js'), 'utf8');
  assert.match(src, /t\('due_partial_paid', null, \{ paid: acc\.partialPaidAmount\.toLocaleString\('en-PK'\), total: acc\.partialTotalAmount\.toLocaleString\('en-PK'\) \}\)/);
  assert.match(src, /partial-paid-badge/);
});

test('dues: no partial payment → no partial figures', () => {
  const refDate = new Date('2026-12-17T12:00:00Z');
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Customer', refDate, { mohalla: 'Test Mohalla' });
  const c = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, c.id, { month: '2026-12', dueAmount: 3000, status: 'pending' }, refDate);
  const { accounts: defaulters } = calculateTopDefaulters(state, { referenceDate: refDate, limit: null });
  const row = defaulters.find(d => d.id === c.id);
  assert.equal(row.partialPaidAmount, 0);
  assert.equal(row.partialTotalAmount, 0);
});
