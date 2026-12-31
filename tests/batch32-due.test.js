// Batch32 Due List (Chief, 2026-12-31) — Code Researcher ki
// 4 asal khamiyan, pattern-fake data only, asal customer
// data kabhi nahi:
// 1) Comma/Urdu rakam bill Due se ghayab: validPrice sirf
//    Number>0 tha, '2,000'/'۲۰۰۰' bill Due/pending/area/
//    health/ranking mein nahi tha, '1e3'/true jhooti priced
//    rakam tha. Ab validPrice canonicalMoneyCents>0 par hai,
//    cents() canonical hai, rakam cents se wapas aati hai
//    (health pricedBill, rankings, owner-command, area/
//    month, monthlySellingAmount sab). Kachra bahar, number
//    shakl byte-identical.
// 2) Upcoming boost draft/reminder ghayab: draft mein satar
//    nahi thi aur Balance due now sirf future ghataata tha;
//    reminder sanitize upcoming gira deta tha, parts jama
//    kul se kam, saari satrein ghayab. Ab har boost apni
//    tareekh ke saath named satar hai (not due yet EN/Urdu),
//    Balance due now = kul − future − upcoming, aur asal
//    message text pin hai, sirf object nahi.
// 3) Bill Reminder button hazir, modal "Customer not
//    found": archived truthiness thi. Core import cycle hai,
//    tracker wala truthyFlag ek helper export hua, chaaron
//    satrein canonical hain — 'false' zinda reminder rakam/
//    WhatsApp sahi, 'yes' bahar.
// 4) Owner-insights archived truthiness: rankings, new-
//    customers, package members, counts, month comparison,
//    area status — ab isArchivedCustomer se, serviceStatus
//    label canonical bucket se. Boolean byte-identical.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const {
  answerOwnerCommand, buildAreaBreakdowns,
  buildCustomerPaymentBehavior, buildCustomerRankings,
  buildMohallaAnalytics, buildMonthToMonthComparison,
  buildSmartDuesRecovery,
} = await import('../owner-insights.js');
const { createWhatsAppFollowupDraft } = await import('../profile-ui.js');
const {
  billReminderBreakdownLines, billReminderDueAmount,
  billReminderDueBreakdown, billReminderWhatsAppUrl,
  buildBillReminderModel, sanitizeBillReminderBreakdown,
} = await import('../bill-reminder.js');
const { billReminderButtonMarkup, truthyFlag } =
  await import('../bill-reminder-tracker.js');
const {
  recoveryChargesByCustomer, recoveryDraftDetails,
  recoveryReminderBreakdown,
} = await import('../owner-ui.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const PHONE = '+92 300 123 4567';

let n = 0;
const pay = (id, amount, date, extra = {}) =>
  ({ id, amount, date, method: 'Cash', ...extra });
const bill = (month, dueAmount, payments = [], dueDate = '2026-12-05') => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments, dueDate,
});
const boost = (startDate, addonFeePKR, boostId) => ({
  boostId, boostMbps: 15, durationDays: 10, addonFeePKR,
  startDate, expiryDate: startDate, chargePaid: false,
  chargePaidAt: '', chargePaymentId: '',
});
const cust = (id, bills = [], extra = {}) => ({
  id, customerNumber: 102, name: 'Alpha Pattern', phone: '03001234567',
  mohalla: 'Pattern Mohalla', area: 'Pattern Mohalla',
  packageSpeed: '10 Mbps', monthlySellingAmount: 2000,
  serviceStatus: 'active', archived: false, bills, manualBaqaya: [],
  speedBoosts: [], ...extra,
});
const dueRow = (customer, charges = new Map()) =>
  buildSmartDuesRecovery({ customers: [customer] }, REF, null, charges)
    .groups.flatMap((g) => g.customers)
    .find((r) => r.customerId === customer.id) ?? null;

// ---------- 1) Comma/Urdu rakam bill Due ----------
test('B32 Due1: comma/Urdu/Arabic bill har satah par 2000 hai, number twin jaisa', () => {
  const twin = (dueAmount) => {
    const customer = cust('twin', [bill('2026-12', dueAmount, [
      pay('twin-p1', 500, '2026-12-03'),
    ])]);
    const state = { customers: [customer] };
    return {
      due: dueRow(customer)?.outstanding ?? null,
      pending: answerOwnerCommand(
        state, 'aaj kis kis ne payment nahi di?', REF).pendingTotal,
      balance: answerOwnerCommand(state, 'Alpha ka balance', REF).rows,
      counts: answerOwnerCommand(
        state, 'Total kitne customer hain?', REF).duesTotal,
      area: buildAreaBreakdowns(state, REF).totals,
      priced: buildAreaBreakdowns(state, REF).pricedBillCount,
      mohalla: buildMohallaAnalytics(state, '2026-12', REF).areas
        .map(({ billed, collected, outstanding }) =>
          ({ billed, collected, outstanding })),
      health: buildCustomerPaymentBehavior(state, customer, REF)
        .totalOutstanding,
      rank: buildCustomerRankings(state,
        { type: 'highest-outstanding', month: '2026-12' }, REF)
        .rows.map(({ value, displayValue }) => ({ value, displayValue })),
      monthCmp: buildMonthToMonthComparison(
        state, '2026-11', '2026-12', REF).monthB.billedAmount,
    };
  };
  const numeric = twin(2000);
  // Number shakl byte-identical pin — asal rakam waisi ki waisi.
  assert.equal(numeric.due, 1500, 'Due scorer 2000-500');
  assert.equal(numeric.pending, 1500);
  assert.equal(numeric.balance[0].bill, 2000);
  assert.equal(numeric.balance[0].paid, 500);
  assert.equal(numeric.area.billed, 2000);
  assert.equal(numeric.area.collected, 500);
  assert.equal(numeric.priced, 1);
  assert.equal(numeric.health, 1500);
  assert.equal(numeric.rank[0].value, 150000);
  assert.equal(numeric.monthCmp, 2000);
  for (const dueAmount of ['2,000', '۲۰۰۰', '٢٠٠٠', '2000', ' 2,000.00 ']) {
    assert.deepEqual(twin(dueAmount), numeric,
      `${dueAmount} number twin jaisa har satah par`);
  }
  // Asal record rewrite nahi hota.
  const customer = cust('raw', [bill('2026-12', '2,000')]);
  const before = JSON.stringify(customer.bills);
  dueRow(customer);
  assert.equal(JSON.stringify(customer.bills), before,
    'khaam shakl waisi ki waisi');
});

test('B32 Due1: kachra/1e3/boolean priced nahi — har satah khaali hai', () => {
  for (const dueAmount of ['abc', '12abc', '1e3', '1E3', '0x10', true,
    false, null, '', 0, '0', -500, [], {}, NaN]) {
    const customer = cust('kachra', [bill('2026-12', dueAmount)]);
    const state = { customers: [customer] };
    const label = JSON.stringify(dueAmount) ?? String(dueAmount);
    assert.equal(dueRow(customer), null, `${label} Due se bahar`);
    assert.equal(answerOwnerCommand(
      state, 'aaj kis kis ne payment nahi di?', REF).pendingTotal, 0,
    `${label} pending 0`);
    assert.equal(buildAreaBreakdowns(state, REF).pricedBillCount, 0,
      `${label} priced gintee se bahar`);
    assert.equal(buildAreaBreakdowns(state, REF).totals.billed, 0);
    assert.equal(buildMohallaAnalytics(state, '2026-12', REF).areas.length, 0,
      `${label} mohalla khaali`);
    assert.equal(buildCustomerPaymentBehavior(state, customer, REF)
      .totalOutstanding, 0, `${label} health 0`);
    assert.equal(buildCustomerRankings(state,
      { type: 'highest-outstanding', month: '2026-12' }, REF).rows.length, 0,
    `${label} ranking khaali`);
  }
});

test('B32 Due1: monthlySellingAmount/package rakam cents se, comma twin jaisa', () => {
  for (const monthlySellingAmount of [2500, '2,500', '۲۵۰۰']) {
    const customer = cust('monthly', [bill('2026-12', 2000)],
      { monthlySellingAmount });
    const state = { customers: [customer] };
    assert.equal(dueRow(customer).monthlyValue, 2500,
      `${String(monthlySellingAmount)} monthlyValue 2500, NaN nahi`);
    const rank = buildCustomerRankings(state,
      { type: 'highest-package', month: '2026-12' }, REF).rows[0];
    assert.equal(rank.value, 2500, 'highest-package rakam cents se');
    assert.equal(rank.displayValue, 'PKR 2,500');
  }
  // Snapshot/schedule rakam bhi canonical hai.
  const snapshot = cust('snapshot', [{
    ...bill('2026-12', 2000),
    packageSnapshot: { nominalPrice: '3,000', label: '10 Mbps' },
  }]);
  assert.equal(buildCustomerRankings({ customers: [snapshot] },
    { type: 'highest-package', month: '2026-12' }, REF).rows[0].value, 3000,
  'snapshot comma rakam');
  const schedule = cust('schedule', [bill('2026-11', 2000)], {
    monthlyPriceSchedule: [{ effectiveMonth: '2026-11', amount: '۲۸۰۰' }],
  });
  assert.equal(buildCustomerRankings({ customers: [schedule] },
    { type: 'highest-package', month: '2026-11' }, REF).rows[0].value, 2800,
  'schedule Urdu rakam');
  for (const monthlySellingAmount of ['1e3', true, 'abc', 0]) {
    const customer = cust('monthly-bad', [bill('2026-12', 2000)],
      { monthlySellingAmount });
    assert.equal(dueRow(customer).monthlyValue, null,
      `${String(monthlySellingAmount)} monthlyValue null`);
  }
});

test('B32 Due1: comma/Urdu adaigi bhi gintii hai, 1e3/boolean adaigi nahi', () => {
  for (const [amount, collected] of [
    [500, 500], ['500', 500], ['۵۰۰', 500], ['1,000', 1000],
    ['1e3', 0], [true, 0], ['abc', 0],
  ]) {
    const customer = cust('pay-amt', [bill('2026-12', 2000, [
      pay('pa-1', amount, '2026-12-03'),
    ])]);
    const state = { customers: [customer] };
    assert.equal(buildAreaBreakdowns(state, REF).totals.collected, collected,
      `adaigi ${String(amount)} collected ${collected}`);
    assert.equal(answerOwnerCommand(state, 'Alpha ka balance', REF)
      .rows[0].paid, collected, `adaigi ${String(amount)} paid`);
  }
});

// ---------- 2) Upcoming boost draft/reminder ----------
const upcomingFixture = () => {
  // Dec bill 2,000 due-now + Jan bill 1,500 future + do
  // upcoming boost 700 (10 Jan) + 300 (1 Feb) = kul 4,500.
  const customer = cust('upcoming', [
    bill('2026-12', 2000),
    bill('2027-01', 1500, [], '2027-01-05'),
  ], {
    speedBoosts: [
      boost('2027-01-10', 700, 'BST-201'),
      boost('2027-02-01', 300, 'BST-202'),
    ],
  });
  const state = { customers: [customer] };
  const charges = recoveryChargesByCustomer(state, [], REF);
  const row = dueRow(customer, charges);
  return { customer, state, row };
};

test('B32 Due2: draft asal message — har boost apni tareekh, due-now kul-future-upcoming', () => {
  const { row } = upcomingFixture();
  assert.equal(row.outstanding, 4500, 'kul future+upcoming samait');
  assert.equal(row.upcomingBoostCents, 100000);
  const details = recoveryDraftDetails(row, null, REF);
  for (const template of ['friendly', 'overdue', 'final']) {
    const draft = createWhatsAppFollowupDraft(
      PHONE, { name: 'Alpha Pattern' }, details, template);
    assert.ok(draft.message.includes(
      'Balance due now: PKR 2,000 (next month\'s bill and upcoming boost are listed separately below).'),
    `${template} due-now = 4500-1500-1000`);
    assert.ok(draft.message.includes('Bill dues due now: PKR 2,000'),
      `${template} bill satar`);
    assert.ok(draft.message.includes(
      'Next month bill (January 2027): PKR 1,500 — due Jan 5 2027, not due yet'),
    `${template} future satar barqarar`);
    assert.ok(draft.message.includes(
      'Upcoming boost / آنے والا بوسٹ: PKR 700 — starts Jan 10 2027, not due yet / ابھی واجب نہیں'),
    `${template} pehla boost apni tareekh ke saath`);
    assert.ok(draft.message.includes(
      'Upcoming boost / آنے والا بوسٹ: PKR 300 — starts Feb 1 2027, not due yet / ابھی واجب نہیں'),
    `${template} doosra boost apni tareekh ke saath`);
    assert.ok(draft.message.includes('Total payable: PKR 4,500'),
      `${template} kul waisa hi`);
    assert.ok(!draft.message.includes('Outstanding balance: PKR 4,500'),
      `${template} kul maang nahi banta`);
  }
});

test('B32 Due2: sirf upcoming — due-now ghata hai, future-only satar byte-identical', () => {
  const onlyUpcoming = createWhatsAppFollowupDraft(
    PHONE, { name: 'Alpha Pattern' }, {
      outstanding: 2700, previousBalance: 0, dueDate: '2026-12-05',
      packageName: '10 Mbps',
      breakdown: {
        billDues: 2000, dueBillDues: 2000, billArrears: 0,
        upcomingBoost: 700,
        upcomingBoosts: [{
          boostId: 'BST-201', startDate: '2027-01-10',
          amountCents: 70000, amount: 700,
        }],
        upcomingBoostStartDate: '2027-01-10',
      },
    }, 'friendly');
  assert.ok(onlyUpcoming.message.includes(
    'Balance due now: PKR 2,000 (upcoming boost is listed separately below).'));
  assert.ok(onlyUpcoming.message.includes(
    'Upcoming boost / آنے والا بوسٹ: PKR 700 — starts Jan 10 2027, not due yet / ابھی واجب نہیں'));
  assert.ok(onlyUpcoming.message.includes('Total payable: PKR 2,700'));
  // Future-only purani satar byte-identical hai.
  const onlyFuture = createWhatsAppFollowupDraft(
    PHONE, { name: 'Alpha Pattern' }, {
      outstanding: 4000, previousBalance: 0, dueDate: '2026-12-05',
      packageName: '10 Mbps',
      breakdown: {
        billDues: 4000, dueBillDues: 2000, billArrears: 0,
        futureBill: 2000, futureMonth: '2027-01',
        futureDueDate: '2027-01-05',
        futureBills: [{ month: '2027-01', balance: 2000, dueDate: '2027-01-05' }],
      },
    }, 'friendly');
  assert.ok(onlyFuture.message.includes(
    "Balance due now: PKR 2,000 (next month's bill is listed separately below)."),
  'future-only satar waisi ki waisi');
  assert.ok(!onlyFuture.message.includes('Upcoming boost'),
    'upcoming na ho to satar nahi');
  // List jama kul se na milay to ek satar kul ki hai,
  // tareekh andazay se nahi banti.
  const mismatched = createWhatsAppFollowupDraft(
    PHONE, { name: 'Alpha Pattern' }, {
      outstanding: 2700, previousBalance: 0, dueDate: '2026-12-05',
      packageName: '10 Mbps',
      breakdown: {
        billDues: 2000, dueBillDues: 2000, billArrears: 0,
        upcomingBoost: 700,
        upcomingBoosts: [{
          boostId: 'BST-X', startDate: '2027-01-10',
          amountCents: 50000, amount: 500,
        }],
      },
    }, 'friendly');
  assert.ok(mismatched.message.includes(
    'Upcoming boost / آنے والا بوسٹ: PKR 700 — not due yet / ابھی واجب نہیں'),
  'jama na milay to kul satar baghair jhooti tareekh ke');
  assert.ok(!mismatched.message.includes('PKR 500'),
    'kharab list rakam satar nahi banti');
});

test('B32 Due2: reminder breakdown upcoming hissa — parts jama kul, satrein wapas', () => {
  const { state } = upcomingFixture();
  const raw = recoveryReminderBreakdown(state, 'upcoming', [], REF);
  assert.equal(raw.total, 4500);
  assert.equal(raw.upcomingBoost, 1000);
  const clean = sanitizeBillReminderBreakdown(raw);
  assert.equal(clean.upcomingBoostCents, 100000, 'upcoming hissa sanitize mein');
  assert.equal(clean.partsCents, 450000, 'parts jama = kul');
  assert.equal(clean.partsCents, clean.totalCents);
  assert.deepEqual(clean.upcomingBoosts.map((e) => [e.startDate, e.amountCents]),
    [['2027-01-10', 70000], ['2027-02-01', 30000]],
    'har boost apni tareekh ke saath');
  const lines = billReminderBreakdownLines(raw, 4500);
  assert.deepEqual(lines, [
    'Bill dues / بل بقایا: PKR 2,000',
    'Next month bill (January 2027) / اگلے مہینے کا بل — due 05/01/2027: PKR 1,500',
    'Upcoming boost / آنے والا بوسٹ — starts 10/01/2027 — not due yet / ابھی واجب نہیں: PKR 700',
    'Upcoming boost / آنے والا بوسٹ — starts 01/02/2027 — not due yet / ابھی واجب نہیں: PKR 300',
  ], 'asal reminder satrein tartib se');
  // Tasaveer model mein bhi wohi satrein hain.
  const model = buildBillReminderModel(
    cust('upcoming'), { month: '2026-12', amount: 4500, breakdown: raw });
  assert.deepEqual(model.breakdownLines, lines, 'model satrein wohi');
  // Pencil-edited rakam par purana qaida barqarar — satrein nahi.
  assert.deepEqual(billReminderBreakdownLines(raw, 4000), [],
    'edited rakam par stale breakdown nahi');
  // Feb31 start tareekh jhooti nahi chhapti.
  const badDate = sanitizeBillReminderBreakdown({
    total: 700, billDues: 0, dueBillDues: 0, upcomingBoost: 700,
    upcomingBoosts: [{ boostId: 'BST-B', startDate: '2027-02-31', amount: 700 }],
    upcomingBoostStartDate: '2027-02-31',
  });
  assert.equal(badDate.upcomingBoosts[0].startDate, null, 'Feb31 bahar');
  assert.ok(billReminderBreakdownLines({
    total: 700, billDues: 0, dueBillDues: 0, upcomingBoost: 700,
    upcomingBoosts: [{ boostId: 'BST-B', startDate: '2027-02-31', amount: 700 }],
  }, 700)[0].includes('not due yet / ابھی واجب نہیں: PKR 700'));
});

// ---------- 3) Bill Reminder archived canonical ----------
test('B32 Due3: archived false zinda — rakam/WhatsApp/modal qaida sahi, yes bahar', () => {
  const { state } = upcomingFixture();
  const raw = recoveryReminderBreakdown(state, 'upcoming', [], REF);
  const deps = { dueBreakdown: () => raw };
  for (const archived of [false, 'false', '0', 0, undefined]) {
    const customer = cust('rem-live', [], { archived });
    assert.equal(billReminderDueAmount(state, customer, '2026-12', deps),
      4500, `archived=${String(archived)} reminder rakam 4500`);
    assert.equal(billReminderDueBreakdown(state, customer, '2026-12', deps)
      .total, 4500);
    const url = billReminderWhatsAppUrl(customer, 4500, raw);
    assert.ok(url.startsWith('https://wa.me/923001234567?text='),
      `archived=${String(archived)} WhatsApp link banta hai`);
    const message = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(message.includes('PKR 4,500'), 'message kul rakam');
    assert.ok(message.includes(
      'Upcoming boost / آنے والا بوسٹ — starts 10/01/2027 — not due yet / ابھی واجب نہیں: PKR 700'),
    'message mein upcoming satar asal text mein hai');
    assert.ok(billReminderButtonMarkup(customer).includes('data-bill-reminder'),
      `archived=${String(archived)} button hazir hai`);
  }
  for (const archived of [true, 1, 'true', '1', 'yes', 'on']) {
    const customer = cust('rem-gone', [], { archived });
    assert.equal(billReminderDueAmount(state, customer, '2026-12', deps), 0,
      `archived=${String(archived)} rakam bahar`);
    assert.equal(billReminderDueBreakdown(state, customer, '2026-12', deps),
      null);
    assert.equal(billReminderWhatsAppUrl(customer, 4500, raw), '',
      `archived=${String(archived)} WhatsApp bahar`);
    assert.equal(billReminderButtonMarkup(customer), '',
      `archived=${String(archived)} button bhi nahi`);
  }
  // Ek helper: tracker wala truthyFlag hi bill-reminder
  // parhta hai, chaaron satrein canonical hain (source pin —
  // modal open DOM wala hai, qaida yahi satar hai).
  assert.equal(truthyFlag('false'), false);
  assert.equal(truthyFlag('yes'), true);
  const reminder = read('bill-reminder.js');
  assert.equal((reminder.match(/truthyFlag\(customer\.archived\)/g) ?? []).length,
    4, 'chaaron archived satrein canonical helper par hain');
  assert.ok(!reminder.includes('!customer || customer.archived'),
    'truthiness wali satar ghayab');
});

// ---------- 4) Owner-insights archived truthiness ----------
test('B32 Due4: archived false zinda har gintee mein, yes bahar, boolean twin jaisa', () => {
  const surfaces = (archived) => {
    const customer = cust('arch', [bill('2026-12', 2000)], {
      archived, connectionDate: '2026-12-30',
    });
    const state = { customers: [customer] };
    return {
      counts: answerOwnerCommand(state, 'Total kitne customer hain?', REF),
      rankActive: buildCustomerRankings(state,
        { type: 'highest-outstanding', month: '2026-12', status: 'active' },
        REF).rows.map((r) => r.serviceStatus),
      rankArchived: buildCustomerRankings(state,
        { type: 'highest-outstanding', month: '2026-12', status: 'archived' },
        REF).rows.map((r) => r.serviceStatus),
      rankAll: buildCustomerRankings(state,
        { type: 'highest-outstanding', month: '2026-12' }, REF)
        .rows.map((r) => r.serviceStatus),
      newCount: answerOwnerCommand(
        state, 'Ajj kon sy new customers add hovy?', REF).count,
      pkg: answerOwnerCommand(
        state, '10 Mbps walay kitne customer hain?', REF).count,
      mohalla: buildMohallaAnalytics(state, '2026-12', REF).areas
        .map(({ activeCustomers, offlineCustomers }) =>
          ({ activeCustomers, offlineCustomers })),
      monthCmp: (() => {
        const cmp = buildMonthToMonthComparison(
          state, '2026-11', '2026-12', REF).monthB;
        return [cmp.activeCustomers, cmp.offlineCustomers,
          cmp.notSetServiceCustomers];
      })(),
    };
  };
  const live = surfaces(false);
  // Boolean shakl byte-identical pin.
  assert.equal(live.counts.active, 1);
  assert.equal(live.counts.archived, 0);
  assert.deepEqual(live.rankActive, ['Active']);
  assert.deepEqual(live.rankArchived, []);
  assert.equal(live.newCount, 1);
  assert.equal(live.pkg, 1);
  assert.deepEqual(live.mohalla, [{ activeCustomers: 1, offlineCustomers: 0 }]);
  assert.deepEqual(live.monthCmp, [1, 0, 0]);
  for (const archived of ['false', '0', 0]) {
    assert.deepEqual(surfaces(archived), live,
      `archived=${String(archived)} boolean false twin jaisa`);
  }
  const gone = surfaces(true);
  assert.equal(gone.counts.active, 0);
  assert.equal(gone.counts.archived, 1);
  assert.deepEqual(gone.rankActive, []);
  assert.deepEqual(gone.rankArchived, ['Archived']);
  assert.deepEqual(gone.rankAll, ['Archived']);
  assert.equal(gone.newCount, 0);
  assert.equal(gone.pkg, 0);
  assert.deepEqual(gone.mohalla, [{ activeCustomers: 0, offlineCustomers: 0 }]);
  assert.deepEqual(gone.monthCmp, [0, 0, 0]);
  for (const archived of ['yes', 'true', '1', 1]) {
    assert.deepEqual(surfaces(archived), gone,
      `archived=${String(archived)} boolean true twin jaisa`);
  }
});

test('B32 Due4: serviceStatus label canonical bucket se har satah par', () => {
  const one = (serviceStatus, archived = false) => {
    const customer = cust('status', [bill('2026-12', 2000)],
      { serviceStatus, archived });
    const state = { customers: [customer] };
    const counts = answerOwnerCommand(
      state, 'Total kitne customer hain?', REF);
    return {
      label: buildCustomerRankings(state,
        { type: 'highest-outstanding', month: '2026-12' }, REF)
        .rows[0]?.serviceStatus,
      counts: [counts.active, counts.offline, counts.notSet],
      mohalla: buildMohallaAnalytics(state, '2026-12', REF).areas
        .map(({ activeCustomers, offlineCustomers }) =>
          [activeCustomers, offlineCustomers]),
      monthCmp: (() => {
        const cmp = buildMonthToMonthComparison(
          state, '2026-11', '2026-12', REF).monthB;
        return [cmp.activeCustomers, cmp.offlineCustomers,
          cmp.notSetServiceCustomers];
      })(),
    };
  };
  assert.deepEqual(one('active'),
    { label: 'Active', counts: [1, 0, 0], mohalla: [[1, 0]], monthCmp: [1, 0, 0] },
    'boolean/ISO shakl byte-identical');
  for (const status of [' Active ', 'ACTIVE', 'active']) {
    assert.equal(one(status).label, 'Active', `${status} Active hai`);
    assert.deepEqual(one(status).counts, [1, 0, 0]);
  }
  for (const status of ['offline', 'OFFLINE', ' Offline ']) {
    assert.equal(one(status).label, 'Offline', `${status} Offline hai`);
    assert.deepEqual(one(status).counts, [0, 1, 0]);
    assert.deepEqual(one(status).mohalla, [[0, 1]]);
    assert.deepEqual(one(status).monthCmp, [0, 1, 0]);
  }
  for (const status of [undefined, '', 'not-set', 'not_set', 'Not chosen',
    'unknown', 'online']) {
    assert.equal(one(status).label, 'Not set',
      `${String(status)} Not set bucket mein hai, label ghayab nahi`);
    assert.deepEqual(one(status).counts, [0, 0, 1],
      `${String(status)} gintee not-set mein`);
  }
  // Ranking status filter bhi bucket par hai.
  const spaced = cust('spaced', [bill('2026-12', 2000)],
    { serviceStatus: ' Active ', archived: 'false' });
  assert.equal(buildCustomerRankings({ customers: [spaced] },
    { type: 'highest-outstanding', month: '2026-12', status: 'active' },
    REF).rows.length, 1, 'filter bucket se milta hai');
  assert.equal(buildCustomerRankings({ customers: [spaced] },
    { type: 'highest-outstanding', month: '2026-12', status: 'offline' },
    REF).rows.length, 0);
});
