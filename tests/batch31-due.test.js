// Batch31 Due List (Chief, 2026-12-31) — Batch30 se security
// check par rukay 4 fix, researcher saboot ke saath, pattern-fake
// data only:
// 1) Slash receipt WhatsApp draft: date 2026/12/10 / month
//    2026/12 / Urdu par draft NULL tha, slash billDueDate
//    'Not recorded', history satar girti thi. Ab
//    canonicalPaymentDate/canonicalBillMonth aaghaz mein, gate
//    canonical, billDueDate+history canonical,
//    formatReceiptMonth canonical. Feb31/2026-13 bahar, ISO
//    byte-identical, record rewrite nahi.
// 2) Voided owner-insights/draft-PAID: voided!==true ki wajah
//    se bill 2000, asal 1000 + voided 'yes' 500 par
//    collected/paid 1500 (sahi 1000); draft voided
//    'true'/'yes'/1 par PAID. Ab isVoidedPayment har jagah,
//    draft mein ek receiptVoided.
// 3) Comma/Urdu priced-waada rakam: '1,500'/'۱۵۰۰' par rakam
//    null, chip/draft ghayab. Ab canonicalMoneyCents/100 sirf
//    >0, kachra null, waada-queue setter achhoota.
// 4) Slash mahina pending/area: 2026/12 par pending 0, Due
//    scorer 2000. Ab canonicalBillMonth sab jagah, allocation
//    forMonth canonical pehle, duplicate slash+ISO dugna guard
//    (pehli priced), namumkin bahar.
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
  answerOwnerCommand, buildAreaBreakdowns, buildMohallaAnalytics,
  buildSmartDuesRecovery,
} = await import('../owner-insights.js');
const { recoveryDraftDetails } = await import('../owner-ui.js');
const {
  createReceiptWhatsAppDraft, createWhatsAppFollowupDraft,
  formatReceiptMonth,
} = await import('../profile-ui.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const PHONE = '+92 300 123 4567';

let n = 0;
const pay = (id, amount, date, extra = {}) =>
  ({ id, amount, date, method: 'Cash', ...extra });
const bill = (month, dueAmount, payments = [], dueDate = '2026-12-05') => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments, dueDate,
});
const cust = (id, bills = [], extra = {}) => ({
  id, customerNumber: 102, name: 'Alpha Pattern', phone: '03001234567',
  mohalla: 'Pattern Mohalla', area: 'Pattern Mohalla',
  packageSpeed: '10 Mbps', monthlySellingAmount: 2000,
  serviceStatus: 'active', archived: false, bills, manualBaqaya: [],
  ...extra,
});
const dueRow = (customer) =>
  buildSmartDuesRecovery({ customers: [customer] }, REF)
    .groups.flatMap((g) => g.customers)
    .find((r) => r.customerId === customer.id) ?? null;

// ---------- 1) Slash receipt WhatsApp draft ----------
const receiptInput = (extra = {}) => ({
  customerName: 'Alpha Pattern', customerNumber: 102, amount: 1000,
  date: '2026-12-10', method: 'Cash', month: '2026-12',
  billStatus: 'partial', billAmount: 2000, balanceDueCents: 100000,
  billDueDate: '2026-12-05',
  previousPayments: [{ date: '2026-11-03', amount: 2000, method: 'Cash' }],
  ...extra,
});

test('B31 Due1: slash/dot/Urdu receipt draft ISO twin ke barabar hai', () => {
  const iso = createReceiptWhatsAppDraft(PHONE, receiptInput());
  assert.ok(iso, 'ISO draft banta hai');
  // ISO byte-identical pin — asal satrein waisi ki waisi.
  assert.ok(iso.message.includes('📅 Received date: Dec 10 2026'));
  assert.ok(iso.message.includes('📆 Billing Month: Dec 2026'));
  assert.ok(iso.message
    .includes('📦 Package date: Dec 1 2026 (renewal day: 1st of every month)'));
  assert.ok(iso.message.includes('🟠 Status: PARTIAL'));
  assert.ok(iso.message.includes('📅 Current Bill Due: Dec 5 2026'));
  assert.ok(iso.message.includes('• Nov 3 2026 · PKR 2,000 · Cash'),
    'history satar maujood');
  for (const [label, extra] of [
    ['slash', {
      date: '2026/12/10', month: '2026/12', billDueDate: '2026/12/05',
      previousPayments: [{ date: '2026/11/03', amount: 2000, method: 'Cash' }],
    }],
    ['dot', {
      date: '2026.12.10', month: '2026.12', billDueDate: '2026.12.05',
      previousPayments: [{ date: '2026.11.03', amount: 2000, method: 'Cash' }],
    }],
    ['urdu', {
      date: '۲۰۲۶/۱۲/۱۰', month: '۲۰۲۶/۱۲', billDueDate: '۲۰۲۶/۱۲/۰۵',
      previousPayments: [{ date: '۲۰۲۶/۱۱/۰۳', amount: 2000, method: 'Cash' }],
    }],
    ['unpadded', { date: '2026/12/10', month: '2026-12' }],
  ]) {
    const draft = createReceiptWhatsAppDraft(PHONE, receiptInput(extra));
    assert.ok(draft, `${label} draft NULL nahi`);
    assert.equal(draft.message, iso.message, `${label} draft ISO jaisa`);
  }
});

test('B31 Due1: formatReceiptMonth canonical, namumkin bahar', () => {
  assert.equal(formatReceiptMonth('2026-12'), 'Dec 2026');
  assert.equal(formatReceiptMonth('2026/12'), 'Dec 2026');
  assert.equal(formatReceiptMonth('2026.12'), 'Dec 2026');
  assert.equal(formatReceiptMonth('۲۰۲۶/۱۲'), 'Dec 2026');
  assert.equal(formatReceiptMonth('2026-13'), null);
  assert.equal(formatReceiptMonth('2026/13'), null);
  assert.equal(formatReceiptMonth('kachra'), null);
  assert.equal(formatReceiptMonth(null), null);
});

test('B31 Due1: Feb31/2026-13 draft bahar, RECEIVED slash billDueDate sach', () => {
  assert.equal(createReceiptWhatsAppDraft(PHONE,
    receiptInput({ date: '2026-02-31' })), null, 'Feb31 date bahar');
  assert.equal(createReceiptWhatsAppDraft(PHONE,
    receiptInput({ date: '2026/02/31' })), null, 'slash Feb31 bahar');
  assert.equal(createReceiptWhatsAppDraft(PHONE,
    receiptInput({ month: '2026/13' })), null, '2026/13 mahina bahar');
  assert.equal(createReceiptWhatsAppDraft(PHONE,
    receiptInput({ month: '2026-13' })), null, '2026-13 mahina bahar');
  // RECEIVED branch (bill context nahi) par bhi slash billDueDate
  // 'Not recorded' nahi, asal tareekh hai.
  const receivedIso = createReceiptWhatsAppDraft(PHONE, receiptInput({
    billStatus: null, billAmount: null, balanceDueCents: null,
  }));
  const receivedSlash = createReceiptWhatsAppDraft(PHONE, receiptInput({
    date: '2026/12/10', month: '2026/12', billDueDate: '2026/12/05',
    billStatus: null, billAmount: null, balanceDueCents: null,
  }));
  assert.ok(receivedSlash.message.includes('✅ Status: RECEIVED'));
  assert.ok(receivedSlash.message.includes('📅 Current Bill Due: Dec 5 2026'),
    'slash billDueDate Not recorded nahi');
  assert.equal(receivedSlash.message, receivedIso.message);
  // Namumkin billDueDate phir bhi Not recorded — andaza nahi.
  const badDue = createReceiptWhatsAppDraft(PHONE,
    receiptInput({ billDueDate: '2026-02-31' }));
  assert.ok(badDue.message.includes('📅 Current Bill Due: Not recorded'));
  // History ki namumkin satar girti hai, asal slash satar rehti hai.
  const history = createReceiptWhatsAppDraft(PHONE, receiptInput({
    previousPayments: [
      { date: '2026-02-31', amount: 500, method: 'Cash' },
      { date: '2026/11/03', amount: 2000, method: 'Cash' },
    ],
  }));
  assert.ok(history.message.includes('• Nov 3 2026 · PKR 2,000 · Cash'));
  assert.ok(!history.message.includes('PKR 500'), 'Feb31 history bahar');
  // Asal record rewrite nahi hota.
  const input = receiptInput({ date: '2026/12/10', month: '2026/12' });
  const before = JSON.stringify(input);
  createReceiptWhatsAppDraft(PHONE, input);
  assert.equal(JSON.stringify(input), before, 'khaam shakl waisi ki waisi');
});

// ---------- 2) Voided owner-insights / draft-PAID ----------
test('B31 Due2: voided yes collected/paid mein nahi — 1000 sahi, 1500 nahi', () => {
  const customer = cust('voided-yes', [
    bill('2026-12', 2000, [
      pay('vy-keep', 1000, '2026-12-03'),
      pay('vy-void', 500, '2026-12-04', { voided: 'yes' }),
    ]),
  ]);
  const state = { customers: [customer] };
  const balance = answerOwnerCommand(state, 'Alpha ka balance', REF);
  assert.equal(balance.intent, 'customer-balance');
  assert.equal(balance.rows[0].bill, 2000);
  assert.equal(balance.rows[0].paid, 1000, 'balance paid voided-yes bahar');
  assert.equal(balance.rows[0].remaining, 1000);
  assert.equal(balance.rows[0].totalOutstanding, 1000);
  const pending = answerOwnerCommand(
    state, 'aaj kis kis ne payment nahi di?', REF);
  assert.equal(pending.intent, 'pending-list');
  assert.equal(pending.rows.length, 1);
  assert.equal(pending.rows[0].paid, 1000, 'pending paid voided-yes bahar');
  assert.equal(pending.rows[0].remaining, 1000);
  assert.equal(pending.pendingTotal, 1000);
  const areas = buildAreaBreakdowns(state, REF);
  assert.equal(areas.totals.billed, 2000);
  assert.equal(areas.totals.collected, 1000, 'area collected voided-yes bahar');
  assert.equal(areas.totals.outstanding, 1000);
  const mohalla = buildMohallaAnalytics(state, '2026-12', REF);
  assert.equal(mohalla.areas[0].billed, 2000);
  assert.equal(mohalla.areas[0].collected, 1000,
    'mohalla collected voided-yes bahar');
  assert.equal(mohalla.areas[0].outstanding, 1000);
});

test('B31 Due2: voided har shakl bahar, false/0 zinda rehtay hain', () => {
  for (const mark of [true, 1, 'true', 'yes', 'y', '1', 'void', 'voided']) {
    const customer = cust(`voided-${String(mark)}`, [
      bill('2026-12', 2000, [
        pay('vm-keep', 1000, '2026-12-03'),
        pay('vm-void', 500, '2026-12-04', { voided: mark }),
      ]),
    ]);
    const state = { customers: [customer] };
    assert.equal(buildAreaBreakdowns(state, REF).totals.collected, 1000,
      `voided=${String(mark)} area collected bahar`);
    assert.equal(buildMohallaAnalytics(state, '2026-12', REF)
      .areas[0].collected, 1000, `voided=${String(mark)} mohalla bahar`);
    assert.equal(answerOwnerCommand(state, 'Alpha ka balance', REF)
      .rows[0].paid, 1000, `voided=${String(mark)} paid bahar`);
  }
  for (const mark of [false, 0, 'false', '0', undefined]) {
    const customer = cust(`zinda-${String(mark)}`, [
      bill('2026-12', 2000, [
        pay('vz-keep', 1000, '2026-12-03'),
        pay('vz-live', 500, '2026-12-04',
          mark === undefined ? {} : { voided: mark }),
      ]),
    ]);
    const state = { customers: [customer] };
    assert.equal(buildAreaBreakdowns(state, REF).totals.collected, 1500,
      `voided=${String(mark)} zinda adaigi gintii hai`);
    assert.equal(answerOwnerCommand(state, 'Alpha ka balance', REF)
      .rows[0].paid, 1500);
  }
});

test('B31 Due2: draft voided true/yes/1 par PAID nahi, VOID hai', () => {
  for (const mark of [true, 'true', 'yes', 1, 'void']) {
    const draft = createReceiptWhatsAppDraft(PHONE, receiptInput({
      amount: 2000, billStatus: 'paid', balanceDueCents: 0, voided: mark,
    }));
    assert.ok(draft.message.includes('❌ Status: VOID'),
      `voided=${String(mark)} VOID`);
    assert.ok(!draft.message.includes('✅ Status: PAID'),
      `voided=${String(mark)} PAID nahi`);
    assert.ok(draft.message
      .includes('This payment was voided and counts as no payment'));
  }
  // Receipt status PAID seedha aaye tab bhi voided jeet-ta hai.
  const statusPaid = createReceiptWhatsAppDraft(PHONE, receiptInput({
    amount: 2000, billStatus: null, status: 'PAID',
    balanceDueCents: 0, voided: 'yes',
  }));
  assert.ok(statusPaid.message.includes('❌ Status: VOID'));
  assert.ok(!statusPaid.message.includes('✅ Status: PAID'));
  // Zinda shakl par PAID barqarar.
  for (const mark of [false, 'false', 0, undefined]) {
    const draft = createReceiptWhatsAppDraft(PHONE, receiptInput({
      amount: 2000, billStatus: 'paid', balanceDueCents: 0,
      ...(mark === undefined ? {} : { voided: mark }),
    }));
    assert.ok(draft.message.includes('✅ Status: PAID'),
      `voided=${String(mark)} PAID barqarar`);
  }
});

// ---------- 3) Comma/Urdu priced-waada rakam ----------
test('B31 Due3: scorer waada rakam comma/Urdu canonical, kachra null', () => {
  for (const [label, promiseAmount, expected] of [
    ['comma', '1,500', 1500],
    ['urdu', '۱۵۰۰', 1500],
    ['arabic-indic', '١٥٠٠', 1500],
    ['decimal', '1,500.50', 1500.5],
    ['number', 1500, 1500],
    ['kachra', 'abc', null],
    ['zero', 0, null],
    ['zero-string', '0', null],
    ['negative', -500, null],
    ['boolean', true, null],
    ['empty', '', null],
  ]) {
    const customer = cust(`waada-${label}`,
      [bill('2026-12', 2000, [])],
      { promiseDate: '2026-12-20', promiseAmount });
    const row = dueRow(customer);
    assert.equal(row.promiseDate, '2026-12-20', `${label} waada tareekh`);
    assert.equal(row.promiseAmount, expected,
      `${label} waada rakam ${String(expected)}`);
  }
});

test('B31 Due3: draft details + followup draft waada rakam canonical', () => {
  for (const [label, promiseAmount, expected] of [
    ['comma', '1,500', 1500],
    ['urdu', '۱۵۰۰', 1500],
    ['kachra', 'abc', null],
    ['zero', '0', null],
  ]) {
    const details = recoveryDraftDetails(
      { promiseDate: '2026/12/20', promiseAmount }, null, REF);
    assert.equal(details.promiseDate, '2026-12-20', `${label} tareekh`);
    assert.equal(details.promiseAmount, expected, `${label} rakam`);
  }
  const followup = (promiseAmount, outstanding = 2000) =>
    createWhatsAppFollowupDraft(PHONE, { name: 'Alpha Pattern' }, {
      outstanding, previousBalance: 0, dueDate: '2026-12-05',
      packageName: '10 Mbps',
      breakdown: { billDues: outstanding, billArrears: 0 },
      promiseDate: '2026-12-20', promiseAsOf: '2026-12-30', promiseAmount,
    }, 'friendly');
  for (const promiseAmount of ['1,500', '۱۵۰۰', 1500]) {
    const draft = followup(promiseAmount);
    assert.ok(draft.message.includes(
      'Waada promise: PKR 1,500 was due on Dec 20 2026'),
    `waada rakam draft mein: ${String(promiseAmount)}`);
  }
  // Waada baqaya se zyada ho to ab-baqi satar bhi canonical rakam se.
  const remaining = followup('1,500', 1000);
  assert.ok(remaining.message.includes(
    'Waada promise: PKR 1,500 was due on Dec 20 2026; now remaining PKR 1,000'));
  // Kachra rakam par waada satar baghair rakam ke, jhooti rakam nahi.
  const garbage = followup('abc');
  assert.ok(garbage.message.includes('Waada promise: was due on Dec 20 2026'));
  assert.ok(!garbage.message.includes('PKR abc'));
  // Chip bhi wohi canonical rakam parhta hai (render source pin —
  // scorer row numeric deta hai, haath ki row par bhi chip sach).
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('canonicalMoneyCents(row.promiseAmount)'),
    'chip canonicalMoneyCents parhta hai');
});

// ---------- 4) Slash mahina pending/area ----------
test('B31 Due4: slash mahina pending/area/balance/counts mein 2000 hai', () => {
  const customer = cust('slash-month', [bill('2026/12', 2000, [])]);
  const state = { customers: [customer] };
  const before = JSON.stringify(customer.bills);
  assert.equal(dueRow(customer).outstanding, 2000, 'Due scorer pin 2000');
  const pending = answerOwnerCommand(
    state, 'aaj kis kis ne payment nahi di?', REF);
  assert.equal(pending.intent, 'pending-list');
  assert.equal(pending.rows.length, 1, 'slash pending ghayab nahi');
  assert.equal(pending.rows[0].bill, 2000);
  assert.equal(pending.rows[0].paid, 0);
  assert.equal(pending.rows[0].remaining, 2000);
  assert.equal(pending.rows[0].dueDate, '2026-12-05');
  assert.equal(pending.pendingTotal, 2000, 'pending 0 nahi, 2000 hai');
  const areaPending = answerOwnerCommand(state, 'Area-wise pending', REF);
  assert.equal(areaPending.intent, 'area-pending');
  assert.equal(areaPending.rows.length, 1);
  assert.equal(areaPending.rows[0].outstanding, 2000);
  assert.equal(areaPending.rows[0].customers, 1);
  const balance = answerOwnerCommand(state, 'Alpha ka balance', REF);
  assert.equal(balance.rows[0].bill, 2000, 'slash bill balance mein');
  assert.equal(balance.rows[0].remaining, 2000);
  assert.equal(balance.rows[0].totalOutstanding, 2000);
  const counts = answerOwnerCommand(state, 'Total kitne customer hain?', REF);
  assert.equal(counts.intent, 'counts-overview');
  assert.equal(counts.billedThisMonth, 1, 'slash mahina billed gintee mein');
  assert.equal(counts.withDues, 1);
  assert.equal(counts.duesTotal, 2000);
  const areas = buildAreaBreakdowns(state, REF);
  assert.equal(areas.pricedBillCount, 1, 'slash priced bill gintee mein');
  assert.equal(areas.totals.billed, 2000);
  assert.equal(areas.totals.outstanding, 2000);
  assert.equal(areas.totals.overdueBills, 1);
  const mohalla = buildMohallaAnalytics(state, '2026-12', REF);
  assert.equal(mohalla.areas.length, 1, 'slash mohalla ghayab nahi');
  assert.equal(mohalla.areas[0].billed, 2000);
  assert.equal(mohalla.areas[0].outstanding, 2000);
  // Mahina slash shakl mein poochha jaye to bhi wohi jawab.
  const mohallaSlash = buildMohallaAnalytics(state, '2026/12', REF);
  assert.equal(mohallaSlash.month, '2026-12');
  assert.deepEqual(mohallaSlash.areas, mohalla.areas);
  assert.equal(JSON.stringify(customer.bills), before,
    'khaam mahina rewrite nahi');
});

test('B31 Due4: slash/Urdu mahina ISO twin jaisa har satah par', () => {
  const twin = (month) => {
    const state = { customers: [cust('twin', [bill(month, 2000, [
      pay('twin-p1', 1000, '2026-12-03'),
    ])])] };
    return {
      pending: answerOwnerCommand(
        state, 'aaj kis kis ne payment nahi di?', REF).rows,
      areaPending: answerOwnerCommand(state, 'Area-wise pending', REF).rows,
      balance: answerOwnerCommand(state, 'Alpha ka balance', REF).rows,
      areas: buildAreaBreakdowns(state, REF).totals,
      mohalla: buildMohallaAnalytics(state, '2026-12', REF).areas,
    };
  };
  const iso = twin('2026-12');
  assert.equal(iso.pending[0].remaining, 1000, 'ISO pin');
  for (const month of ['2026/12', '2026.12', '۲۰۲۶/۱۲']) {
    assert.deepEqual(twin(month), iso, `${month} ISO twin jaisa`);
  }
});

test('B31 Due4: duplicate slash+ISO dugna nahi, pehli priced jeet-ti hai', () => {
  const duplicate = cust('dup-month', [
    bill('2026/12', 2000, []),
    bill('2026-12', 2000, []),
  ]);
  const dupState = { customers: [duplicate] };
  const pending = answerOwnerCommand(
    dupState, 'aaj kis kis ne payment nahi di?', REF);
  assert.equal(pending.rows.length, 1, 'duplicate pending ek satar');
  assert.equal(pending.pendingTotal, 2000, 'dugna 4000 nahi');
  assert.equal(answerOwnerCommand(dupState, 'Alpha ka balance', REF)
    .rows[0].totalOutstanding, 2000);
  assert.equal(answerOwnerCommand(dupState, 'Total kitne customer hain?', REF)
    .duesTotal, 2000);
  const areas = buildAreaBreakdowns(dupState, REF);
  assert.equal(areas.pricedBillCount, 1, 'duplicate priced ek dafa');
  assert.equal(areas.totals.billed, 2000);
  assert.equal(areas.totals.outstanding, 2000);
  assert.equal(buildMohallaAnalytics(dupState, '2026-12', REF)
    .areas[0].billed, 2000, 'mohalla dugna nahi');
  // Unpriced pehle, priced slash baad mein — priced satar jeet-ti hai.
  const unpricedFirst = cust('unpriced-first', [
    bill('2026-12', null, []),
    bill('2026/12', 2000, []),
  ]);
  const ufState = { customers: [unpricedFirst] };
  assert.equal(answerOwnerCommand(
    ufState, 'aaj kis kis ne payment nahi di?', REF).pendingTotal, 2000,
  'unpriced pehle priced ko nahi rokta');
  assert.equal(answerOwnerCommand(ufState, 'Alpha ka balance', REF)
    .rows[0].bill, 2000);
  const ufAreas = buildAreaBreakdowns(ufState, REF);
  assert.equal(ufAreas.pricedBillCount, 1);
  assert.equal(ufAreas.unpricedBillCount, 1,
    'unpriced gintee purani tarah barqarar (neighbour pin)');
  assert.equal(ufAreas.totals.billed, 2000);
  assert.equal(buildMohallaAnalytics(ufState, '2026-12', REF)
    .areas[0].billed, 2000, 'mohalla priced satar parhta hai');
});

test('B31 Due4: namumkin mahina bahar, allocation canonical pehle', () => {
  const customer = cust('bad-month', [
    bill('2026/13', 2000, [], '2026-12-05'),
    bill('2026-12', 2000, []),
  ]);
  const state = { customers: [customer] };
  assert.equal(answerOwnerCommand(
    state, 'aaj kis kis ne payment nahi di?', REF).pendingTotal, 2000,
  'namumkin pending mein nahi, kul dugna nahi');
  assert.equal(answerOwnerCommand(state, 'Alpha ka balance', REF)
    .rows[0].totalOutstanding, 2000);
  const counts = answerOwnerCommand(state, 'Total kitne customer hain?', REF);
  assert.equal(counts.duesTotal, 2000);
  assert.equal(counts.billedThisMonth, 1);
  const areas = buildAreaBreakdowns(state, REF);
  assert.equal(areas.pricedBillCount, 1, 'namumkin priced gintee se bahar');
  assert.equal(areas.totals.billed, 2000);
  // Sirf namumkin mahina ho to har satah khaali hai.
  const onlyBad = { customers: [cust('only-bad', [bill('2026/13', 2000, [])])] };
  assert.equal(answerOwnerCommand(
    onlyBad, 'aaj kis kis ne payment nahi di?', REF).rows.length, 0);
  assert.equal(buildAreaBreakdowns(onlyBad, REF).pricedBillCount, 0);
  assert.equal(buildMohallaAnalytics(onlyBad, '2026-12', REF).areas.length, 0);
  // Allocation lookup canonical pehle, khaam shakl fallback —
  // stub allocations dono shaklein alag alag de kar pin.
  const slashState = { customers: [cust('alloc-slash', [bill('2026/12', 2000, [])])] };
  const canonicalOnly = {
    forMonth: (id, month) => (month === '2026-12'
      ? { balanceDueCents: 70000 } : undefined),
  };
  assert.equal(buildAreaBreakdowns(slashState, REF, canonicalOnly)
    .totals.outstanding, 700, 'area allocation canonical pehle');
  assert.equal(buildMohallaAnalytics(slashState, '2026-12', REF, canonicalOnly)
    .areas[0].outstanding, 700, 'mohalla allocation canonical pehle');
  const rawOnly = {
    forMonth: (id, month) => (month === '2026/12'
      ? { balanceDueCents: 30000 } : undefined),
  };
  assert.equal(buildAreaBreakdowns(slashState, REF, rawOnly)
    .totals.outstanding, 300, 'area allocation khaam fallback barqarar');
  assert.equal(buildMohallaAnalytics(slashState, '2026-12', REF, rawOnly)
    .areas[0].outstanding, 300, 'mohalla allocation khaam fallback');
});
