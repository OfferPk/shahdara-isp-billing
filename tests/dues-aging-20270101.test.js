// Dues aging (Chief spec): 30/60/90 din nishan, future bill aging
// mein nahi, rakam Due/Dashboard exact (bill + manual baqaya).
// Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateDuesAgingBreakdown, generateDuesAgingCsv, generateDuesAgingBriefing } from '../dashboard-dues-aging.js';

const REF = new Date('2027-01-01T12:00:00+05:00');
const state = {
  customers: [{
    id: 'c1', customerNumber: 1, name: 'Test Customer', area: 'Test Mohalla',
    archived: false, isFreeConnection: false, serviceStatus: 'active',
    bills: [
      { month: '2026-12', dueAmount: 2000, payments: [] },
      { month: '2026-10', dueAmount: 2000, payments: [] },
      { month: '2027-02', dueAmount: 2000, payments: [] },
    ],
    manualBaqaya: [{ id: 'MBQ-1', amount: 700, date: '2026-11-15', note: 'test' }],
  }],
};

test('aging: future bill bahar alag gintee, baqaya bucket mein, kul exact', () => {
  const data = calculateDuesAgingBreakdown(state, REF);
  // kul = Dec 2000 + Oct 2000 + baqaya 700; future Feb 2000 NAHI
  assert.equal(data.totalOutstanding, 4700);
  assert.equal(data.futureBillsCount, 1);
  assert.equal(data.futureAmountPkr, 2000);
  assert.equal(data.excludedBillsCount, 0);
  assert.equal(data.manualBaqayaPkr, 700);
  const bucketSum = data.buckets.reduce((sum, b) => sum + b.totalOverdue, 0);
  assert.equal(bucketSum, 4700);
  const row = data.customers[0];
  assert.equal(row.totalDue, 4700);
  assert.equal(row.manualBaqayaPkr, 700);
  // Dec bill due 5 Dec -> 27 din b0_30; baqaya 15 Nov -> 47 din b31_60;
  // Oct bill due 5 Oct -> 88 din b61_90
  assert.equal(row.b0_30, 2000);
  assert.equal(row.b31_60, 700);
  assert.equal(row.b61_90, 2000);
  assert.equal(row.primaryBucket, 'b61_90');
});

test('aging note: CSV + briefing future/baqaya satar ek sach', () => {
  const data = calculateDuesAgingBreakdown(state, REF);
  for (const text of [generateDuesAgingCsv(data, REF), generateDuesAgingBriefing(data, REF)]) {
    assert.match(text, /Future bills not aged: 1 bill/);
    assert.match(text, /Manual baqaya included in aging total/);
  }
});

test('aging: sirf baqaya wala customer bhi list mein, archived bahar', () => {
  const only = {
    customers: [
      { id: 'c2', name: 'Test Baqaya Only', bills: [], manualBaqaya: [{ id: 'MBQ-2', amount: 900, date: '2026-09-01', note: '' }] },
      { id: 'c3', name: 'Test Archived', archived: true, bills: [{ month: '2026-12', dueAmount: 2000, payments: [] }], manualBaqaya: [] },
    ],
  };
  const data = calculateDuesAgingBreakdown(only, REF);
  assert.equal(data.totalOutstanding, 900);
  assert.equal(data.customers.length, 1);
  assert.equal(data.customers[0].b90_plus, 900);
});
