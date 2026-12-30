// Batch29 Due List (Chief, 2026-12-30) — Code Researcher ki
// 4 asal khamiyan + 1 chhota fix, pattern-fake data only:
// 1) Slash/dot/Urdu mahina history/health se ghayab tha:
//    '2026/10' paid + '2026/12' unpaid health null, score 38;
//    ISO twin health 87, score 31. Slash current unpaid par
//    health 100 (Dec scored se bahar), '2026/13' kul dugna,
//    duplicate shaklon par receipts dugni. Ab canonicalBillMonth
//    har jagah, namumkin bahar, duplicate pehli priced ek dafa,
//    receipts paymentCopyKey se ek dafa, app.js basis mirror bhi
//    canonical. Stored record rewrite nahi, ISO byte-identical.
// 2) Slash dueDate/payment late history se saaf thay, Feb31
//    dueDate 302 din overdue deta tha. Ab canonicalPaymentDate
//    due/payment/credit par, late/delay/settlement/sort aur
//    Due overdue/oldest/future wohi; future fallback month-05
//    sirf canonical null par.
// 3) Slash waada chip/filter/High floor se ghayab tha. Ab
//    canonicalPaymentDate scorer + owner-ui guard dono par;
//    Feb31 band, floor sirf due-now hisay par barqarar.
// 4) Slash adaigi last-payment se ghayab thi. Ab latestReceiptFor
//    canonicalPaymentDate + canonicalBillMonth + paymentCopyKey;
//    voided/fully-reversed bahar, partial effective barqarar.
// 5) Chhota: behavior receipts voided gintay thay (isVoidedPayment
//    import istemal nahi hota tha) — ab voided bahar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { buildCustomerPaymentBehavior, buildCustomerRankings, buildSmartDuesRecovery } =
  await import('../owner-insights.js');
const {
  recoveryDraftDetails, recoveryPriorityMatches, recoveryCardWordMatches,
  recoveryRowMatches,
} = await import('../owner-ui.js');
const { latestReceiptFor } = await import('../profile-ui.js');
const { calculatePaymentAllocations } = await import('../core.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);
const dueRow = (customer) =>
  rowsOf(buildSmartDuesRecovery({ customers: [customer] }, REF))
    .find((r) => r.customerId === customer.id) ?? null;
const behaviorOf = (customer) =>
  buildCustomerPaymentBehavior({ customers: [customer] }, customer, REF);

let n = 0;
const pay = (id, amount, date, extra = {}) => ({ id, amount, date, ...extra });
const bill = (month, dueAmount, payments = [], dueDate = undefined) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  ...(dueDate === undefined ? {} : { dueDate }),
});
const cust = (id, bills = [], extra = {}) => ({
  id, customerNumber: 102, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills, manualBaqaya: [], ...extra,
});
// Oct/Nov paid (3rd), Dec unpaid — mahina shakl badal badal kar.
const historyCust = (id, months, shape = (m, d) => `${m}-${d}`) => cust(id, [
  bill(months[0], 2000, [pay(`${id}-p1`, 2000, shape('2026-10', '03'))], shape('2026-10', '05')),
  bill(months[1], 2000, [pay(`${id}-p2`, 2000, shape('2026-11', '03'))], shape('2026-11', '05')),
  bill(months[2], 2000, [], shape('2026-12', '05')),
]);

// ---------- 1) Slash/dot/Urdu mahina history/health ----------
test('B29 Due1: slash/dot/Urdu mahina ISO twin jaisa — health 87, score 31, Regular Payer', () => {
  const iso = historyCust('iso', ['2026-10', '2026-11', '2026-12']);
  const isoBehavior = behaviorOf(iso);
  assert.equal(isoBehavior.health.score, 87, 'ISO health pin');
  assert.equal(dueRow(iso).priorityScore, 31, 'ISO score pin');
  for (const [label, months] of [
    ['slash', ['2026/10', '2026/11', '2026/12']],
    ['dot', ['2026.10', '2026.11', '2026.12']],
    ['urdu', ['۲۰۲۶/۱۰', '۲۰۲۶/۱۱', '۲۰۲۶/۱۲']],
    ['unpadded', ['2026-10', '2026/11', '2026-12']],
  ]) {
    const customer = historyCust(label, months);
    const behavior = behaviorOf(customer);
    assert.equal(behavior.health.score, 87, `${label} health ghayab nahi`);
    assert.equal(behavior.health.category, 'Good');
    assert.deepEqual(behavior.health.reasons, isoBehavior.health.reasons,
      `${label} health wajah ISO jaisi`);
    assert.equal(behavior.totalOutstanding, 2000, `${label} kul`);
    assert.equal(behavior.currentBill?.month, '2026-12', `${label} current bill`);
    assert.equal(behavior.currentBill?.status, 'Pending');
    assert.equal(behavior.totalPayments, 2, `${label} receipts`);
    assert.equal(behavior.averageMonthlyPaymentBasis,
      '3 saved priced bill months', `${label} basis gintee`);
    assert.deepEqual(behavior.bills.map((row) => row.month),
      ['2026-12', '2026-11', '2026-10'], `${label} bill tartib canonical`);
    const row = dueRow(customer);
    assert.equal(row.priorityScore, 31, `${label} score ISO jaisa (38 nahi)`);
    assert.equal(row.healthTag.tag, 'Regular Payer', `${label} tag`);
    assert.equal(row.components.history, 3, `${label} history points`);
  }
});

test('B29 Due1: slash current unpaid health 100 nahi — Dec scored mein hai', () => {
  const customer = cust('slash-current', [
    bill('2026-10', 2000, [pay('sc-p1', 2000, '2026-10-03')], '2026-10-05'),
    bill('2026-11', 2000, [pay('sc-p2', 2000, '2026-11-03')], '2026-11-05'),
    bill('2026/12', 2000, [], '2026-12-05'),
  ]);
  const behavior = behaviorOf(customer);
  assert.equal(behavior.health.score, 87, 'slash Dec unpaid health 87, 100 nahi');
  assert.equal(behavior.currentBill?.month, '2026-12');
  assert.equal(behavior.totalOutstanding, 2000);
});

test('B29 Due1: namumkin mahina bahar — 2026/13 kul dugna nahi, receipt bhi bahar', () => {
  for (const badMonth of ['2026/13', '2026-13', '۲۰۲۶/۱۳', '2026/00']) {
    const customer = cust(`bad-${badMonth}`, [
      bill('2026-11', 2000, [], '2026-11-05'),
      bill(badMonth, 2000, [pay('bad-p1', 2000, '2026-12-03')], '2026-12-05'),
      bill('2026-12', 2000, [pay('bad-p2', 2000, '2026-12-03')], '2026-12-05'),
    ]);
    const behavior = behaviorOf(customer);
    assert.equal(behavior.totalOutstanding, 2000,
      `${badMonth} kul mein nahi (4000 nahi)`);
    assert.deepEqual(behavior.bills.map((row) => row.month),
      ['2026-12', '2026-11']);
    assert.equal(behavior.totalPayments, 1,
      `${badMonth} receipt bahar, sirf Dec receipt`);
    assert.equal(dueRow(customer).outstanding, 2000, `${badMonth} Due kul`);
  }
});

test('B29 Due1: duplicate shaklein — pehli priced ek dafa, copy receipt ek dafa', () => {
  const customer = cust('dup-shapes', [
    bill('2026-10', 2000, [pay('dup-p0', 2000, '2026-10-03')], '2026-10-05'),
    bill('2026-11', 2000, [pay('dup-p1', 2000, '2026-11-03')], '2026-11-05'),
    // Wahi Nov bill doosri shakl mein, wahi receipt slash tareekh se copy.
    bill('2026/11', 2000, [pay('dup-p1', 2000, '2026/11/03')], '2026/11/05'),
    bill('2026-12', 2000, [], '2026-12-05'),
  ]);
  const behavior = behaviorOf(customer);
  assert.deepEqual(behavior.bills.map((row) => row.month),
    ['2026-12', '2026-11', '2026-10'], 'Nov ek dafa');
  assert.equal(behavior.totalPayments, 2, 'copy receipt dugni nahi');
  assert.equal(behavior.totalPaymentAmount, 4000);
  assert.equal(behavior.totalOutstanding, 2000, 'sirf Dec baqi');
  assert.equal(behavior.health.score, 87);
  // Alag id wali asal adaigi duplicate satar par bhi receipt hai.
  const distinct = cust('dup-distinct', [
    bill('2026-11', 2000, [pay('dd-p1', 1000, '2026-11-03')], '2026-11-05'),
    bill('2026/11', 2000, [pay('dd-p2', 500, '2026/11/04')], '2026/11/05'),
  ]);
  const distinctBehavior = behaviorOf(distinct);
  assert.equal(distinctBehavior.totalPayments, 2, 'alag adaigi ghayab nahi');
  assert.equal(distinctBehavior.totalPaymentAmount, 1500);
});

test('B29 Due1: stored record rewrite nahi, ISO behavior byte-identical pin', () => {
  const customer = historyCust('stored', ['2026/10', '2026/11', '2026/12']);
  const before = JSON.stringify(customer.bills);
  behaviorOf(customer);
  dueRow(customer);
  assert.equal(JSON.stringify(customer.bills), before,
    'khaam mahina/tareekh waisi ki waisi');
  const iso = behaviorOf(historyCust('iso-pin', ['2026-10', '2026-11', '2026-12']));
  assert.equal(iso.health.score, 87);
  assert.equal(iso.latePaymentCount, 0);
  assert.equal(iso.averagePaymentDelayDays, 0);
  assert.deepEqual(iso.receipts.map((row) => [row.date, row.month, row.dueDate]),
    [['2026-11-03', '2026-11', '2026-11-05'],
     ['2026-10-03', '2026-10', '2026-10-05']], 'ISO receipts tartib/shakal wohi');
  assert.deepEqual(iso.currentBill, {
    month: '2026-12', dueAmount: 2000, balanceDue: 2000,
    dueDate: '2026-12-05', status: 'Pending',
  });
});

test('B29 Due1: app.js basis mirror canonical mahina parhta hai (source pin)', () => {
  const app = read('app.js');
  const segment = app.slice(app.indexOf('function profileAvgPaymentBasis'));
  const body = segment.slice(0, segment.indexOf('\n}'));
  assert.ok(body.includes('canonicalBillMonth'),
    'basis mirror canonicalBillMonth istemal karta hai');
  assert.ok(!body.includes('bill.month <='), 'khaam mahina muqabla ghayab');
});

// ---------- 2) Slash dueDate/payment late history ----------
test('B29 Due2: slash dueDate/payment late gintee ISO twin jaisi', () => {
  const slashShape = (m, d) => `${m.replace('-', '/')}/${d}`;
  const slash = cust('slash-late', [
    bill('2026/10', 2000, [pay('sl-p1', 2000, '2026/10/10')], '2026/10/05'),
    bill('2026/11', 2000, [pay('sl-p2', 2000, '2026/11/03')], '2026/11/05'),
    bill('2026/12', 2000, [], '2026/12/05'),
  ]);
  const iso = cust('iso-late', [
    bill('2026-10', 2000, [pay('il-p1', 2000, '2026-10-10')], '2026-10-05'),
    bill('2026-11', 2000, [pay('il-p2', 2000, '2026-11-03')], '2026-11-05'),
    bill('2026-12', 2000, [], '2026-12-05'),
  ]);
  assert.ok(slashShape('2026-10', '05') === '2026/10/05');
  const behavior = behaviorOf(slash);
  const isoBehavior = behaviorOf(iso);
  assert.equal(behavior.latePaymentCount, 1, 'slash late receipt gintii hai');
  assert.equal(behavior.lateBillCount, isoBehavior.lateBillCount);
  assert.equal(behavior.averagePaymentDelayDays, 2.5, 'Oct 5 + Nov 0 ka average');
  assert.equal(behavior.delaySampleCount, 2);
  assert.equal(behavior.longestOverdueDays, 25, 'Dec 5 se 30 tak');
  assert.deepEqual(behavior.health, isoBehavior.health, 'health ISO twin jaisi');
  assert.deepEqual(behavior.receipts.map((row) => row.date),
    ['2026-11-03', '2026-10-10'], 'receipt tareekh canonical, tartib sahi');
  const nov = behavior.bills.find((row) => row.month === '2026-11');
  assert.equal(nov.settlementDate, '2026-11-03');
  assert.equal(nov.dueDate, '2026-11-05');
});

test('B29 Due2: credit source slash tareekh settlement mein gintii hai', () => {
  const customer = cust('credit-slash', [
    bill('2026-10', 2000, [pay('cs-p1', 4000, '2026/10/03')], '2026/10/05'),
    bill('2026-11', 2000, [], '2026/11/05'),
    bill('2026-12', 2000, [], '2026/12/05'),
  ]);
  const behavior = behaviorOf(customer);
  const nov = behavior.bills.find((row) => row.month === '2026-11');
  assert.equal(nov.balanceCents, 0, 'advance credit Nov band karta hai');
  assert.equal(nov.settlementDate, '2026-10-03',
    'credit tareekh canonical settlement hai');
  assert.equal(behavior.delaySampleCount, 2);
});

test('B29 Due2: Feb31 dueDate/payment 302 din nahi — late history saaf', () => {
  const badDue = cust('feb31-due', [
    bill('2026-02', 2000, [], '2026-02-31'),
  ]);
  const behavior = behaviorOf(badDue);
  assert.equal(behavior.longestOverdueDays, 0, 'Feb31 overdue din nahi deta');
  assert.equal(behavior.bills[0].dueDate, null);
  const row = dueRow(badDue);
  assert.equal(row.longestOverdueDays, null, 'Due overdue ghayab, 302 nahi');
  assert.equal(row.components.overdue, 0);
  assert.equal(row.oldestDueDate, null);
  const badPay = cust('feb31-pay', [
    bill('2026-10', 2000, [pay('fp-p1', 2000, '2026-10-03')], '2026-10-05'),
    bill('2026-11', 2000, [pay('fp-p2', 2000, '2026-11-31')], '2026-11-05'),
    bill('2026-12', 2000, [], '2026-12-05'),
  ]);
  const payBehavior = behaviorOf(badPay);
  assert.equal(payBehavior.latePaymentCount, 0, 'namumkin adaigi late nahi');
  assert.equal(payBehavior.delaySampleCount, 1,
    'namumkin settlement delay sample se bahar');
  assert.equal(payBehavior.bills.find((r) => r.month === '2026-11')
    .settlementDate, null);
});

test('B29 Due2: Due overdue/oldest/future canonical — fallback sirf null par', () => {
  const customer = cust('due-dates', [
    bill('2026-11', 2000, [], '2026/11/20'),
    bill('2026-12', 2000, [], '2026-12-05'),
    bill('2027-01', 1500, [], '2027/01/07'),
  ]);
  const row = dueRow(customer);
  assert.equal(row.longestOverdueDays, 40, 'Nov 20 se Dec 30');
  assert.equal(row.oldestBillMonth, '2026-11');
  assert.equal(row.oldestDueDate, '2026-11-20', 'oldest tareekh canonical');
  assert.deepEqual(row.futureBills.map((f) => [f.month, f.dueDate]),
    [['2027-01', '2027-01-07']], 'future slash dueDate canonical, fallback nahi');
  assert.equal(row.futureDueDate, '2027-01-07');
  const badFuture = dueRow(cust('future-feb31', [
    bill('2026-12', 2000, [], '2026-12-05'),
    bill('2027-01', 1500, [], '2027-02-31'),
  ]));
  assert.equal(badFuture.futureBills[0].dueDate, '2027-01-05',
    'namumkin future dueDate par month-05 fallback');
  const noDueFuture = dueRow(cust('future-nodue', [
    bill('2026-12', 2000, [], '2026-12-05'),
    bill('2027-01', 1500, []),
  ]));
  assert.equal(noDueFuture.futureBills[0].dueDate, '2027-01-05',
    'dueDate na ho to month-05 barqarar');
});

// ---------- 3) Slash waada chip/filter/High floor ----------
test('B29 Due3: slash/Urdu waada overdue — row, floor, pill, search, draft sab sach', () => {
  for (const [label, promiseDate] of [
    ['slash', '2026/12/20'], ['dot', '2026.12.20'], ['urdu', '۲۰۲۶/۱۲/۲۰'],
  ]) {
    const customer = cust(`waada-${label}`,
      [bill('2026-12', 2000, [], '2026-12-05')],
      { promiseDate, promiseAmount: 2000 });
    const row = dueRow(customer);
    assert.equal(row.promiseDate, '2026-12-20', `${label} waada canonical`);
    assert.equal(row.waadaDue, true);
    assert.equal(row.waadaOverdue, true);
    assert.equal(row.highPriorityFloor, true, `${label} High floor`);
    assert.equal(row.group, 'High Priority');
    assert.ok(row.highPrioritySignals
      .includes('Waada overdue since 2026-12-20'), `${label} signal canonical`);
    assert.equal(recoveryPriorityMatches(row, 'waada'), true, `${label} pill`);
    assert.equal(recoveryCardWordMatches(row, 'waada'), true, `${label} search`);
    assert.equal(recoveryRowMatches(row, customer, { priority: 'waada' }),
      true, `${label} filter`);
    const details = recoveryDraftDetails(row, null, REF);
    assert.equal(details.promiseDate, '2026-12-20', `${label} draft waada`);
    assert.equal(details.promiseAmount, 2000);
  }
});

test('B29 Due3: aanay wala slash waada chip sach, pill/floor nahi; Feb31 band', () => {
  const future = cust('waada-future',
    [bill('2026-12', 2000, [], '2026-12-05')],
    { promiseDate: '2027/01/10', promiseAmount: 2000 });
  const futureRow = dueRow(future);
  assert.equal(futureRow.promiseDate, '2027-01-10', 'chip tareekh canonical');
  assert.equal(futureRow.waadaDue, false);
  assert.equal(recoveryCardWordMatches(futureRow, 'waada'), true,
    'search waada aanay walay par bhi');
  assert.equal(recoveryPriorityMatches(futureRow, 'waada'), false,
    'pill sirf due waada');
  assert.ok(!futureRow.highPrioritySignals
    .some((s) => s.includes('Waada')), 'aanay wala waada floor nahi');
  const bad = cust('waada-feb31',
    [bill('2026-12', 2000, [], '2026-12-05')],
    { promiseDate: '2026-02-31', promiseAmount: 2000 });
  const badRow = dueRow(bad);
  assert.equal(badRow.promiseDate, null, 'Feb31 waada ghayab');
  assert.equal(badRow.waadaDue, false);
  assert.equal(recoveryCardWordMatches(badRow, 'waada'), false);
  assert.equal(recoveryPriorityMatches(badRow, 'waada'), false);
  assert.equal(recoveryDraftDetails(badRow, null, REF).promiseDate, null);
  // Haath ki bani row: slash waada baghair waadaDue ke pill/search mein,
  // Feb31 waadaDue=true ke saath bhi band (owner-ui guard wohi qaida).
  assert.equal(recoveryPriorityMatches(
    { promiseDate: '2026/12/20' }, 'waada'), true, 'guard slash waada');
  assert.equal(recoveryCardWordMatches(
    { promiseDate: '2027/01/10' }, 'waada'), true);
  assert.equal(recoveryPriorityMatches(
    { promiseDate: '2026-02-31', waadaDue: true }, 'waada'), false,
  'guard Feb31 band');
  assert.equal(recoveryCardWordMatches(
    { promiseDate: '2026-02-31', waadaDue: true }, 'waada'), false);
  assert.equal(recoveryDraftDetails(
    { promiseDate: '2026/12/20', promiseAmount: 1500 }, null, REF)
    .promiseDate, '2026-12-20', 'draft guard slash canonical');
});

test('B29 Due3: waada floor sirf due-now — future-only par slash waada floor nahi', () => {
  const customer = cust('waada-future-only',
    [bill('2027-01', 1500, [], '2027-01-05')],
    { promiseDate: '2026/12/20', promiseAmount: 1500 });
  const row = dueRow(customer);
  assert.equal(row.promiseDate, '2026-12-20', 'chip sach rehta hai');
  assert.equal(row.waadaOverdue, true);
  assert.equal(row.highPriorityFloor, false,
    'aanay wali rakam par High floor nahi (Batch28 qaida)');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('canonicalPaymentDate(row.promiseDate)'),
    'render chip canonical waada parhta hai (source pin)');
});

// ---------- 4) Slash adaigi last-payment ----------
test('B29 Due4: slash adaigi last payment hai — tareekh/mahina canonical', () => {
  const customer = cust('slash-last', [
    bill('2026-11', 2000, [pay('last-old', 2000, '2026-11-03')], '2026-11-05'),
    bill('2026/12', 2000, [pay('last-new', 1500, '2026/12/10')], '2026/12/05'),
  ]);
  const latest = latestReceiptFor(customer);
  assert.equal(latest?.id, 'last-new', 'slash adaigi ghayab nahi');
  assert.equal(latest?.date, '2026-12-10');
  assert.equal(latest?.month, '2026-12');
  assert.equal(latest?.amount, 1500);
  const urdu = cust('urdu-last', [
    bill('۲۰۲۶/۱۲', 2000, [pay('urdu-p1', 2000, '۲۰۲۶/۱۲/۱۰')], '2026-12-05'),
  ]);
  assert.equal(latestReceiptFor(urdu)?.date, '2026-12-10');
  assert.equal(latestReceiptFor(urdu)?.month, '2026-12');
});

test('B29 Due4: copy shaklein ek receipt, voided/fully-reversed bahar, partial effective', () => {
  const copy = cust('copy-last', [
    bill('2026-11', 2000, [pay('copy-p1', 2000, '2026-11-03')], '2026-11-05'),
    bill('2026/12', 2000, [pay('copy-p1', 2000, '2026/11/03')], '2026-12-05'),
  ]);
  assert.equal(latestReceiptFor(copy)?.id, 'copy-p1');
  assert.equal(latestReceiptFor(copy)?.date, '2026-11-03');
  const voided = cust('voided-slash-last', [
    bill('2026-12', 2000, [
      pay('keep-p1', 1000, '2026/12/05'),
      pay('void-p1', 2000, '2026/12/20', { voided: true }),
    ], '2026-12-05'),
  ]);
  assert.equal(latestReceiptFor(voided)?.id, 'keep-p1',
    'voided slash adaigi last nahi');
  const fully = cust('fully-slash', [
    bill('2026-11', 2000, [pay('full-old', 1000, '2026-11-05')], '2026-11-05'),
    bill('2026-12', 2000, [
      pay('full-new', 2000, '2026/12/05'),
      pay('full-rev', -2000, '2026/12/06',
        { reversalLink: { reversesPaymentId: 'full-new', date: '2026-12-06' } }),
    ], '2026-12-05'),
  ]);
  assert.equal(latestReceiptFor(fully)?.id, 'full-old',
    'fully reversed slash adaigi last nahi');
  const partial = cust('partial-slash', [
    bill('2026-12', 2000, [
      pay('part-p1', 2000, '2026/12/05'),
      pay('part-rev', -500, '2026/12/06',
        { reversalLink: { reversesPaymentId: 'part-p1', date: '2026-12-06' } }),
    ], '2026-12-05'),
  ]);
  const latest = latestReceiptFor(partial);
  assert.equal(latest?.amount, 1500, 'partial effective barqarar');
  assert.equal(latest?.date, '2026-12-05');
});

// ---------- 5) Voided receipts behavior se bahar ----------
test('B29 Due5: voided adaigi behavior receipts/late/partial mein nahi gintii', () => {
  const customer = cust('voided-behavior', [
    bill('2026-10', 2000, [
      pay('vb-p1', 2000, '2026-10-03'),
      pay('vb-void', 500, '2026-10-20', { voided: true }),
    ], '2026-10-05'),
    bill('2026-11', 2000, [
      pay('vb-p2', 2000, '2026-11-03'),
      pay('vb-void2', 700, '2026-11-20', { voided: true }),
    ], '2026-11-05'),
    bill('2026-12', 2000, [], '2026-12-05'),
  ]);
  const behavior = behaviorOf(customer);
  assert.equal(behavior.totalPayments, 2, 'voided receipt nahi');
  assert.equal(behavior.totalPaymentAmount, 4000, 'voided rakam nahi');
  assert.equal(behavior.latePaymentCount, 0, 'voided late nahi');
  assert.equal(behavior.partialPaymentCount, 0, 'voided partial nahi');
  assert.equal(behavior.highestPayment, 2000);
  assert.equal(behavior.health.score, 87);
  assert.equal(dueRow(customer).latePaymentCount, 0);
  // 'yes' shakl bhi voided hai receipts ke liye (isVoidedPayment).
  const yesShape = cust('voided-yes-behavior', [
    bill('2026-12', 2000, [
      pay('vy-p1', 1000, '2026-12-03'),
      pay('vy-void', 500, '2026-12-20', { voided: 'yes' }),
    ], '2026-12-05'),
  ]);
  assert.equal(behaviorOf(yesShape).totalPayments, 1);
  assert.equal(behaviorOf(yesShape).latePaymentCount, 0);
  // Integrator residual: allocation engine bhi 'yes' voided ko
  // balance mein nahi gintaa — 2000 bill, 1000 asal, 500 voided
  // 'yes' => baqaya 1000 (pehle 500), receipts 1000.
  const alloc = calculatePaymentAllocations({ customers: [yesShape] })
    .forMonth(yesShape.id, '2026-12');
  assert.equal(alloc.actualReceiptsCents, 100000, 'engine receipts voided-yes bahar');
  assert.equal(alloc.balanceDueCents, 100000, 'engine baqaya voided-yes se kam nahi');
});

test('B29 Due edge: unpriced pehle priced slash baad mein, aaj ka waada, numeric copy, rankings', () => {
  const unpricedFirst = cust('unpriced-first', [
    bill('2026-11', null, [pay('uf-p1', 500, '2026/11/03')]),
    bill('2026/11', 2000, [pay('uf-p2', 1500, '2026/11/04')], '2026/11/05'),
    bill('2026-12', 2000, [], '2026-12-05'),
  ]);
  const behavior = behaviorOf(unpricedFirst);
  assert.deepEqual(behavior.bills.map((row) => [row.month, row.balanceCents]),
    [['2026-12', 200000], ['2026-11', 0]],
    'priced satar jeet-ti hai, unpriced adaigi credit mein hai');
  assert.equal(behavior.totalPayments, 2);
  const waadaToday = dueRow(cust('waada-today',
    [bill('2026-12', 2000, [], '2026-12-05')],
    { promiseDate: '2026/12/30', promiseAmount: 2000 }));
  assert.equal(waadaToday.promiseDate, '2026-12-30');
  assert.equal(waadaToday.waadaDue, true, 'aaj ka waada due hai');
  assert.equal(waadaToday.waadaOverdue, false, 'aaj ka waada overdue nahi');
  const numericCopy = cust('numeric-copy', [
    bill('2026-11', 2000, [pay(777, 2000, '2026-11-03')], '2026-11-05'),
    bill('2026-12', 2000, [pay(777, 2000, '2026/11/03')], '2026-12-05'),
  ]);
  assert.equal(behaviorOf(numericCopy).totalPayments, 1,
    'numeric id copy bhi ek receipt');
  assert.equal(latestReceiptFor(numericCopy)?.date, '2026-11-03');
  const rankingCust = cust('ranking-slash', [
    bill('2026/12', 2000, [pay('rk-p1', 2000, '2026/12/10')], '2026/12/05'),
  ]);
  assert.equal(buildCustomerRankings({ customers: [rankingCust] },
    { type: 'repeat-late', month: '2026-12' }, REF).rows[0]?.value, 1,
  'rankings repeat-late slash tareekh gintaa hai');
});
