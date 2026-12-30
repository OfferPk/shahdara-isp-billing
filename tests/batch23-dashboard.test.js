// Batch23 Dashboard (Chief, 2026-12-29): duplicate mahina dugna,
// cash handover collector+rakam, installation pehchan+focus,
// closing ghayab mahinay. Pattern-fake sirf — asal customer data
// kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDashboard, buildMonthlyClosingSnapshot, monthPendingCents,
  canonicalBillMonth, dedupedCustomerMonthBills, autoClosePreviousMonth
} from '../core.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import {
  duesBreakdown, monthlyClosingReport, installPendingDashboardHtml,
  installPendingRowSubject, installationPendingRows
} from '../dashboard-install-pending.js';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');

function duplicateState() {
  return {
    customers: [
      {
        id: 'fake-1', customerNumber: 102, name: 'Pattern One', nameUrdu: 'پیٹرن ون',
        mohalla: 'Pattern Mohalla', archived: false,
        connectionFee: 20000, connectionFeeCollected: 5000,
        bills: [
          { month: '2026-12', dueAmount: 2000, payments: [] },
          { month: '2026-12', dueAmount: 2000, payments: [] },
          { month: '2026-1', dueAmount: 1000, payments: [] },
          { month: '2026-01', dueAmount: 1000, payments: [] },
          { month: '2026-13', dueAmount: 9000, payments: [] },
          { month: '2027-01', dueAmount: 1500, payments: [] },
          { month: '2027-02', dueAmount: 3000, payments: [] }
        ],
        manualBaqaya: [{ id: 'MBQ-1', amount: 700, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }]
      },
      {
        id: 'fake-2', customerNumber: 103, name: 'Pattern One', nameUrdu: 'پیٹرن دو',
        mohalla: 'Doosra Mohalla', archived: true,
        connectionFee: 10000, connectionFeeCollected: 0,
        bills: [{ month: '2026-12', dueAmount: 9999, payments: [] }],
        manualBaqaya: []
      }
    ],
    expenses: [],
    monthlyClosings: []
  };
}

test('B23 duplicate mahina: KPI = profile jama, canonical, impossible bahar', () => {
  assert.equal(canonicalBillMonth('2026-1'), '2026-01');
  assert.equal(canonicalBillMonth('۲۰۲۶-۱'), '2026-01');
  assert.equal(canonicalBillMonth('２０２６-１２'), '2026-12');
  assert.equal(canonicalBillMonth('2026-13'), null);
  assert.equal(canonicalBillMonth('2026-00'), null);
  assert.equal(canonicalBillMonth('0000-01'), null);
  assert.equal(canonicalBillMonth('kachra'), null);
  assert.deepEqual(
    dedupedCustomerMonthBills(duplicateState().customers[0]).map((row) => row.month).sort(),
    ['2026-01', '2026-12', '2027-01', '2027-02']);
  // Priced ke baad unpriced duplicate priced satar nahi mitata.
  const pricedFirst = dedupedCustomerMonthBills({ bills: [
    { month: '2026-12', dueAmount: 2000, payments: [] },
    { month: '2026-12', dueAmount: null, payments: [] }
  ] });
  assert.equal(pricedFirst.length, 1);
  assert.equal(pricedFirst[0].bill.dueAmount, 2000);

  const state = duplicateState();
  // Differential oracle: Dashboard Total Dues = ghair-archived
  // profiles ke totalOutstandingFigures ka jama, cent exact.
  const profileSumCents = state.customers
    .filter((customer) => !customer.archived)
    .reduce((sum, customer) => sum + totalOutstandingFigures(customer).totalCents, 0);
  assert.equal(profileSumCents, 820000);
  assert.equal(calculateDashboard(state, REF).totalDue * 100, profileSumCents);
  // currentMonthDue purana alag figure hai (archived shamil pin
  // barqarar) magar duplicate Dec ek dafa: 2000 + 9999.
  assert.equal(calculateDashboard(state, REF).currentMonthDue, 11999);

  const breakdown = duesBreakdown(state, REF);
  assert.deepEqual(
    [breakdown.thisMonthCents, breakdown.nextMonthCents,
      breakdown.olderManualCents, breakdown.futureCents, breakdown.oldTotalCents],
    [200000, 150000, 170000, 300000, 820000]);
  assert.equal(breakdown.oldTotalCents, profileSumCents);

  // Dec 2000 do satar: monthPending ek dafa, snapshot billed ek dafa.
  assert.deepEqual(monthPendingCents(state, '2026-12'),
    { pendingCents: 200000, pendingBillCount: 1 });
  assert.deepEqual(monthPendingCents(state, '2026-1'),
    { pendingCents: 100000, pendingBillCount: 1 });
  assert.deepEqual(monthPendingCents(state, '2026-13'),
    { pendingCents: 0, pendingBillCount: 0 });
  const snapshot = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.equal(snapshot.pending, 2000);
  assert.equal(snapshot.billCount, 2); // fake-1 deduped + archived fake-2
  assert.equal(snapshot.billedAmount, 11999);
});

test('B23 closing collection: copy receipt dugna nahi, billed ek dafa', () => {
  const state = {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false,
      bills: [
        { month: '2026-12', dueAmount: 2000, payments: [{ id: 'p-copy', amount: 500, date: '2026-12-10', method: 'Cash' }] },
        { month: '2026-12', dueAmount: 2000, payments: [{ id: 'p-copy', amount: 500, date: '2026-12-10', method: 'Cash' }] }
      ],
      manualBaqaya: []
    }],
    expenses: [], monthlyClosings: []
  };
  const snapshot = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.equal(snapshot.billedAmount, 2000);
  assert.equal(snapshot.collection, 500);
  assert.equal(snapshot.paymentCount, 1);
});

test('B23 breakdown aagay ke mahinay label sachai EN+UR', () => {
  const state = duplicateState();
  const en = installPendingDashboardHtml({ state, lang: 'en', referenceDate: REF });
  assert.match(en, /Aagay ke mahinon ka baqaya/);
  assert.match(en, /Purana \/ manual baqaya/);
  const ur = installPendingDashboardHtml({ state, lang: 'ur', referenceDate: REF });
  assert.match(ur, /آگے کے مہینوں کا بقایا/);
  const app = read('app.js');
  assert.match(app, /bd\.futureCents > 0/);
  assert.match(app, /t\('b23_future_months'\)/);
});

function cashState() {
  return {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false,
        bills: [{ month: '2026-12', dueAmount: 5000, payments: [
          { id: 'p1', amount: 1000, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' },
          { id: 'p2', amount: 2000, date: '2026-12-29', method: 'Cash', paidBy: 'Nasir' },
          { id: 'p3', amount: 5000, date: '2026-12-29', method: 'JazzCash', paidBy: 'Saad' },
          { id: 'p4', amount: 1500, date: '2026-12-28', method: 'Cash at Hassan shop' }
        ] }]
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true,
        bills: [{ month: '2026-12', dueAmount: 700, payments: [
          { id: 'p5', amount: 700, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' }
        ] }]
      }
    ],
    billing: []
  };
}
const storageOf = (handovers) => ({ getItem: () => JSON.stringify(handovers) });

test('B23 cash: collector+rakam ghata, archived shamil, expected se zyada baqaya', () => {
  const summary = calculateCashInHand(cashState(), REF, storageOf([
    // Saad ki receipts 1000 + archived 700 = 1700 expected,
    // counted 1200: kami 500 baqaya. Nasir 2000 achhoota.
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1700, countedCash: 1200 },
    // Hassan expected 1000 par receipt 1500: zyada 500 baqaya.
    { date: '2026-12-28', collectorName: 'Hassan', expectedCash: 1000, countedCash: 1000 }
  ]));
  assert.deepEqual(summary, {
    today: '2026-12-29', amountCents: 300000, count: 3,
    oldestDate: '2026-12-28', oldestAgeDays: 1,
    todayUnhandedCents: 250000, olderUnhandedCents: 50000, todayHandedCents: 120000,
    handedReversalRecoverCents: 0
  });
  // Bina handover archived cash bhi haath mein hai.
  const noHandover = calculateCashInHand(cashState(), REF, storageOf([]));
  assert.equal(noHandover.amountCents, 520000);
  assert.equal(noHandover.todayUnhandedCents, 370000);
});

test('B23 cash: All Till hi poori tareekh, surplus doosray ko nahi ghata', () => {
  const state = {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false,
      bills: [{ month: '2026-12', payments: [
        { id: 'p1', amount: 1000, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' },
        { id: 'p2', amount: 2000, date: '2026-12-29', method: 'Cash', paidBy: 'Nasir' }
      ] }]
    }],
    billing: []
  };
  const allTill = calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'All Physical Cash / General Till', expectedCash: 3000, countedCash: 2500 }
  ]));
  assert.deepEqual([allTill.amountCents, allTill.count, allTill.todayHandedCents], [50000, 1, 250000]);

  const namedOnly = calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 1000 }
  ]));
  assert.deepEqual([namedOnly.amountCents, namedOnly.count], [200000, 1]);

  const surplus = calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 5000 }
  ]));
  assert.equal(surplus.amountCents, 200000);
  assert.equal(surplus.todayHandedCents, 100000);

  // Correction: ek collector ka aakhri record jeet-ta hai.
  const corrected = calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 0 },
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 1000 }
  ]));
  assert.equal(corrected.amountCents, 200000);

  // Purana date-only record apna daira band karta hai; expected-only
  // credit deta hai; kharab counted kuch nahi ghata.
  assert.equal(calculateCashInHand(state, REF, storageOf([{ date: '2026-12-29' }])).amountCents, 0);
  assert.equal(calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 400 }
  ])).amountCents, 260000);
  assert.equal(calculateCashInHand(state, REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: -5 }
  ])).amountCents, 300000);
});

test('B23 cash refresh callback: save par card refresh, dono setup jagah', () => {
  const closing = read('dashboard-daily-closing.js');
  const app = read('app.js');
  assert.match(closing, /onHandoverSaved/);
  assert.match(closing, /onHandoverSaved\(res\)/);
  assert.equal((app.match(/onHandoverSaved: \(\) => renderDashboard\(\)/g) || []).length, 2);
});

test('B23 installation pehchan: #number + Urdu naam satar/search/confirm', () => {
  const customers = duplicateState().customers;
  const rows = installationPendingRows(customers);
  // Archived fake-2 queue mein nahi; fake-1 pehchan ke saath hai.
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerNumber, 102);
  assert.equal(rows[0].nameUrdu, 'پیٹرن ون');
  assert.equal(installPendingRowSubject(rows[0]), '#102 Pattern One · پیٹرن ون');
  assert.equal(installPendingRowSubject({ name: 'Pattern' }), 'Pattern');
  assert.equal(installPendingRowSubject(null), '');

  const en = installPendingDashboardHtml({
    state: { customers, monthlyClosings: [] }, lang: 'en', referenceDate: REF
  });
  assert.match(en, /<strong>#102 Pattern One · پیٹرن ون<\/strong>/);
  const search = en.match(/data-b21-search="([^"]*)"/)[1];
  assert.ok(search.includes('#102'), search);
  assert.ok(search.includes('102'), search);
  assert.ok(search.includes('پیٹرن ون'), search);
  assert.match(en, /placeholder="Naam, #number, Urdu naam ya mohalla"/);
  const ur = installPendingDashboardHtml({
    state: { customers, monthlyClosings: [] }, lang: 'ur', referenceDate: REF
  });
  assert.match(ur, /placeholder="نام، نمبر، اردو نام یا محلہ"/);

  const app = read('app.js');
  assert.match(app, /subject: installPendingRowSubject\(result\.row\)/);
  // Filter Urdu digits fold + '# 102' canonical.
  assert.match(app, /replace\(\/\^#\\s\+\/, '#'\)/);
});

test('B23 installation focus: typed/focus/scroll preserve, save baad usi satar', () => {
  const app = read('app.js');
  assert.match(app, /const typedValues = new Map\(\)/);
  assert.match(app, /el\.value === el\.defaultValue/);
  assert.match(app, /const focusKey =/);
  assert.match(app, /selectionStart/);
  assert.match(app, /window\.scrollTo\(scrollX, scrollY\)/);
  assert.match(app, /let installPendingFocusId = ''/);
  assert.equal((app.match(/installPendingFocusId = result\.savedId;/g) || []).length, 2);
  assert.match(app, /focusTarget\.scrollIntoView\(\{ block: 'nearest' \}\)/);
  // Save shuda satar ki typed rakam wapas nahi aati.
  assert.match(app, /key\.endsWith\(`:\$\{savedFocusId\}`\)/);
});

test('B23 closing ghayab mahinay tartib se band, Batch22 definition', () => {
  const jan = new Date('2027-01-15T12:00:00+05:00');
  const state = {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false,
        bills: [
          { month: '2026-10', dueAmount: 1000, payments: [] },
          { month: '2026-11', dueAmount: 2000, payments: [] },
          { month: '2026-12', dueAmount: 3000, payments: [] }
        ],
        manualBaqaya: []
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true,
        bills: [{ month: '2026-12', dueAmount: 9999, payments: [] }],
        manualBaqaya: []
      }
    ],
    expenses: [],
    monthlyClosings: [{ month: '2026-09', pending: 111, billedAmount: 111, collection: 0, expenses: 0, profit: 0 }]
  };
  const closed = autoClosePreviousMonth(state, jan);
  assert.deepEqual(closed.monthlyClosings.map((row) => row.month),
    ['2026-12', '2026-11', '2026-10', '2026-09']);
  const byMonth = Object.fromEntries(closed.monthlyClosings.map((row) => [row.month, row]));
  assert.equal(byMonth['2026-09'].pending, 111); // mehfooz achhoota
  assert.deepEqual(
    [byMonth['2026-10'].pending, byMonth['2026-11'].pending, byMonth['2026-12'].pending],
    [1000, 2000, 3000]); // archived 9999 bahar, ek definition
  assert.equal(byMonth['2026-12'].previousMonthComparison.month, '2026-11');
  assert.equal(byMonth['2026-12'].previousMonthComparison.source, 'saved-snapshot');
  assert.equal(byMonth['2026-11'].previousMonthComparison.source, 'saved-snapshot');
  // Dobara chalana kuch nahi badalta.
  assert.equal(autoClosePreviousMonth(closed, jan), closed);

  // Pehli dafa koi mehfooz closing nahi: sirf pichhla mahina.
  const first = autoClosePreviousMonth({ ...state, monthlyClosings: [] }, jan);
  assert.deepEqual(first.monthlyClosings.map((row) => row.month), ['2026-12']);
});

test('B23 closing report record-nahi satar, cumulative andaza nahi', () => {
  const jan = new Date('2027-01-15T12:00:00+05:00');
  const state = {
    customers: [],
    monthlyClosings: [
      { month: '2026-09', pending: 100 },
      { month: '2026-12', pending: 400 }
    ]
  };
  const report = monthlyClosingReport(state, 500, jan);
  assert.deepEqual(report.rows.map((row) => [row.month, row.pending, row.cumulative, row.saved, row.missing]), [
    ['2026-09', 100, 100, true, false],
    ['2026-10', null, 100, false, true],
    ['2026-11', null, 100, false, true],
    ['2026-12', 400, 500, true, false],
    ['2027-01', 500, 1000, false, false]
  ]);
  assert.equal(report.cumulativeTotal, 1000);

  const htmlState = { ...duplicateState(), monthlyClosings: state.monthlyClosings };
  const en = installPendingDashboardHtml({ state: htmlState, lang: 'en', referenceDate: jan });
  assert.match(en, /closing record nahi/);
  assert.match(en, /Is mahinay ki closing mehfooz nahi/);
  const ur = installPendingDashboardHtml({ state: htmlState, lang: 'ur', referenceDate: jan });
  assert.match(ur, /کلوزنگ ریکارڈ نہیں/);
  assert.match(ur, /اس مہینے کی کلوزنگ محفوظ نہیں/);
});

test('B23 wiring pins: dashboard.css achhooti, i18n parity', () => {
  const css = read('dashboard.css');
  assert.ok(!css.includes('b23-'));
  const nav = read('nav-language.js');
  const keys = [...nav.matchAll(/^\s+(b23_[a-z_]+):/gm)].map((m) => m[1]);
  const counts = {};
  for (const key of keys) counts[key] = (counts[key] || 0) + 1;
  assert.deepEqual(Object.keys(counts).sort(),
    ['b23_closing_missing', 'b23_closing_no_record', 'b23_future_months']);
  assert.ok(Object.values(counts).every((count) => count === 2), JSON.stringify(counts));
});
