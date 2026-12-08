import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExpenseCategoryTotals,
  buildStaffSalarySummaries
} from '../form-validation.js';

const mockExpenses = [
  { id: 'exp-1', date: '2026-10-05', category: 'Electricity', amount: 8500 },
  { id: 'exp-2', date: '2026-10-12', category: 'Repairs', amount: 1200 },
  { id: 'exp-3', date: '2026-09-28', category: 'Nayatel bill', amount: 45000 },
  { id: 'exp-4', date: '2026-10-15', category: 'Salary — Saad', amount: 15400 },
  { id: 'exp-5', date: '2026-10-02', category: 'Tools', amount: 3500 },
  { id: 'exp-6', date: '2026-10-20', category: 'Electricity', amount: 1500 }
];

test('buildExpenseCategoryTotals: groups, counts and sums per category', () => {
  const totals = buildExpenseCategoryTotals(mockExpenses);
  const byCategory = Object.fromEntries(totals.map(entry => [entry.category, entry]));
  assert.equal(byCategory['Electricity'].count, 2);
  assert.equal(byCategory['Electricity'].total, 10000);
  assert.equal(byCategory['Nayatel bill'].count, 1);
  assert.equal(byCategory['Nayatel bill'].total, 45000);
  assert.equal(byCategory['Tools'].total, 3500);
  assert.equal(totals.length, 5);
});

test('buildExpenseCategoryTotals: sorts by total descending, ties by category name', () => {
  const totals = buildExpenseCategoryTotals(mockExpenses);
  assert.deepEqual(
    totals.map(entry => entry.category),
    ['Nayatel bill', 'Salary — Saad', 'Electricity', 'Tools', 'Repairs']
  );
  const tied = buildExpenseCategoryTotals([
    { id: 'a', date: '2026-10-01', category: 'Repairs', amount: 500 },
    { id: 'b', date: '2026-10-02', category: 'Cable', amount: 500 }
  ]);
  assert.deepEqual(tied.map(entry => entry.category), ['Cable', 'Repairs']);
});

test('buildExpenseCategoryTotals: hand-computed filtered subset (October only)', () => {
  const october = mockExpenses.filter(row => row.date.startsWith('2026-10'));
  const totals = buildExpenseCategoryTotals(october);
  const grand = totals.reduce((sum, entry) => sum + entry.total, 0);
  // 8500 + 1200 + 15400 + 3500 + 1500 = 30100
  assert.equal(grand, 30100);
  assert.equal(totals.find(entry => entry.category === 'Nayatel bill'), undefined);
});

test('buildExpenseCategoryTotals: empty input, missing category, non-numeric amount', () => {
  assert.deepEqual(buildExpenseCategoryTotals([]), []);
  assert.deepEqual(buildExpenseCategoryTotals(), []);
  const totals = buildExpenseCategoryTotals([
    { id: 'a', date: '2026-10-01', amount: 700 },
    { id: 'b', date: '2026-10-02', category: 'Tools', amount: 'not-a-number' },
    { id: 'c', date: '2026-10-03', category: 'Tools', amount: 100.5 },
    { id: 'd', date: '2026-10-04', category: 'Tools', amount: 200.25 }
  ]);
  const unrecorded = totals.find(entry => entry.category === 'Not recorded');
  assert.equal(unrecorded.count, 1);
  assert.equal(unrecorded.total, 700);
  const tools = totals.find(entry => entry.category === 'Tools');
  assert.equal(tools.count, 3);
  assert.equal(tools.total, 300.75);
});

// Monthly staff salary cards (Payroll tab): buildStaffSalarySummaries.
// Fake rows only — amounts are synthetic fixtures, never real figures.
// The current month is passed in explicitly so the tests never depend on
// the calendar date they run on.
const fakeSalaryRows = (current) => {
  const prev = `${current.slice(0, 5)}${String(Number(current.slice(5, 7)) - 1).padStart(2, '0')}`;
  return [
    { id: 'f1', date: `${current}-03`, category: 'Salary — Saad', amount: 4000 },
    { id: 'f2', date: `${current}-18`, category: 'Salary — Saad', amount: 3500 },
    { id: 'f3', date: `${prev}-05`, category: 'Salary — Saad', amount: 4200 },
    { id: 'f4', date: `${prev}-20`, category: 'Salary — Saad', amount: 3800 },
    { id: 'f5', date: `${prev}-27`, category: 'Salary — Saad', amount: 3900 },
    { id: 'f6', date: `${current}-10`, category: 'Salary — Umair', amount: 2000 },
    { id: 'f7', date: `${prev}-12`, category: 'Salary — Umair', amount: 3000 },
    { id: 'f8', date: `${current}-02`, category: 'Electricity', amount: 1500 }
  ];
};

test('buildStaffSalarySummaries: per-staff This-Month split + All-Time totals (fake rows)', () => {
  const current = '2026-12';
  const summaries = buildStaffSalarySummaries(fakeSalaryRows(current), current);
  assert.equal(summaries.length, 2);
  const saad = summaries.find(entry => entry.name === 'Saad');
  assert.equal(saad.category, 'Salary — Saad');
  assert.equal(saad.thisMonthCount, 2);
  assert.equal(saad.thisMonthTotal, 7500);
  assert.deepEqual(saad.thisMonthAmounts, [4000, 3500]);
  assert.equal(saad.allTimeCount, 5);
  assert.equal(saad.allTimeTotal, 19400);
  const umair = summaries.find(entry => entry.name === 'Umair');
  assert.equal(umair.thisMonthCount, 1);
  assert.equal(umair.thisMonthTotal, 2000);
  assert.deepEqual(umair.thisMonthAmounts, [2000]);
  assert.equal(umair.allTimeCount, 2);
  assert.equal(umair.allTimeTotal, 5000);
});

test('buildStaffSalarySummaries: non-salary categories never produce a card', () => {
  const summaries = buildStaffSalarySummaries(fakeSalaryRows('2026-12'), '2026-12');
  assert.ok(!summaries.some(entry => entry.name === 'Electricity'));
  assert.ok(!summaries.some(entry => entry.category === 'Electricity'));
  assert.deepEqual(buildStaffSalarySummaries([
    { id: 'x1', date: '2026-12-02', category: 'Electricity', amount: 1500 }
  ], '2026-12'), []);
});

test('buildStaffSalarySummaries: sorts by this-month total descending, then name ascending', () => {
  const summaries = buildStaffSalarySummaries(fakeSalaryRows('2026-12'), '2026-12');
  assert.deepEqual(summaries.map(entry => entry.name), ['Saad', 'Umair']);
  const tied = buildStaffSalarySummaries([
    { id: 't1', date: '2026-12-05', category: 'Salary — Zara', amount: 1000 },
    { id: 't2', date: '2026-12-06', category: 'Salary — Amir', amount: 1000 }
  ], '2026-12');
  assert.deepEqual(tied.map(entry => entry.name), ['Amir', 'Zara']);
});

test('buildStaffSalarySummaries: staff with entries but none this month still gets a card', () => {
  const summaries = buildStaffSalarySummaries([
    { id: 'o1', date: '2026-11-05', category: 'Salary — Saad', amount: 4200 },
    { id: 'o2', date: '2026-12-03', category: 'Salary — Umair', amount: 2000 }
  ], '2026-12');
  assert.equal(summaries.length, 2);
  const saad = summaries.find(entry => entry.name === 'Saad');
  assert.equal(saad.thisMonthCount, 0);
  assert.equal(saad.thisMonthTotal, 0);
  assert.deepEqual(saad.thisMonthAmounts, []);
  assert.equal(saad.allTimeCount, 1);
  assert.equal(saad.allTimeTotal, 4200);
  // Umair (paid this month) sorts first; Saad keeps his card below.
  assert.equal(summaries[0].name, 'Umair');
});

test('buildStaffSalarySummaries: breakdown amounts are in payment-date order, not ledger order', () => {
  const summaries = buildStaffSalarySummaries([
    { id: 'd1', date: '2026-12-18', category: 'Salary — Saad', amount: 3500 },
    { id: 'd2', date: '2026-12-03', category: 'Salary — Saad', amount: 4000 }
  ], '2026-12');
  assert.deepEqual(summaries[0].thisMonthAmounts, [4000, 3500]);
});

test('buildStaffSalarySummaries: empty input and missing current month', () => {
  assert.deepEqual(buildStaffSalarySummaries([], '2026-12'), []);
  assert.deepEqual(buildStaffSalarySummaries(), []);
  const summaries = buildStaffSalarySummaries(fakeSalaryRows('2026-12'), '');
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].thisMonthCount, 0);
  assert.equal(summaries[0].allTimeTotal, 19400);
});
