// Batch27 Due List (Chief, 2026-12-30) — Code Researcher ki
// 4 asal khamiyan, pattern-fake data only, asal customer
// data kabhi nahi:
// 1) Slash/dot bill mahina: owner-insights ki local hyphen-only
//    canonicalBillMonth core ki shared canonicalBillMonth se
//    badli; missingCurrentMonthBillDue current/prior canonical
//    muqabla karta hai. Due row = profile, stored shakl
//    rewrite nahi, duplicate shaklein ek dafa, 2026/13 bahar.
// 2) Card breakdown jama = kul: named hisay ek dafa (due bill,
//    next month, manual baqaya, ticket, boost, installation),
//    Bill satar mein future chhupa nahi, due-now Collect seam
//    rakam apnay naam se, kul next+installation samait saaf
//    lafzon mein, poori chaudi satar 360px Urdu RTL na katay.
//    Misaal kul 8800, hisay jama 8800, due-now 2800 alag.
// 3) Reversed adaigi last payment nahi: latestReceiptFor
//    effective receipt (fully reversed skip, partial effective
//    1500), ghalat calendar tareekh bahar, card/template/
//    WhatsApp toggle/confirmation draft ek helper, voided
//    qaida barqarar.
// 4) Phone satrein validity: shared validatePakistanPhone
//    qaida, landline sirf Call (WhatsApp label nahi), naqabil
//    number warning satar EN/UR link baghair + edit maujood,
//    valid WhatsApp satar = Send draft number, short alternate
//    tel link nahi. Batch26 dedupe/wa.me pin barqarar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { buildSmartDuesRecovery } = await import('../owner-insights.js');
const {
  calculatePaymentAllocations, missingCurrentMonthBillDue, whatsappPhoneFor,
} = await import('../core.js');
const { totalOutstandingFigures } = await import('../manual-baqaya.js');
const {
  recoveryCardBreakdown, recoveryCollectSeam, recoveryPhoneLines,
  recoveryPhoneHref, recoveryPhoneValidity, recoveryCanonicalPhoneDigits,
  recoveryDraftDetails,
} = await import('../owner-ui.js');
const { latestReceiptFor, createWhatsAppFollowupDraft } = await import('../profile-ui.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);
const dueRow = (customer, charges = new Map()) =>
  rowsOf(buildSmartDuesRecovery({ customers: [customer] }, REF, null, charges))
    .find((r) => r.customerId === customer.id) ?? null;

let n = 0;
const bill = (month, dueAmount, payments = []) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  dueDate: '2026-11-05',
});
const pay = (id, amount, date, extra = {}) => ({ id, amount, date, method: 'Cash', ...extra });
const cust = (id, bills = [], extra = {}) => ({
  id, customerNumber: 102, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills, manualBaqaya: [], ...extra,
});

// ---------- 1) Slash/dot bill mahina ----------
test('B27 Due1: Nov slash 2000 unpaid + Dec paid — Due row = profile 2000, stored shakl achhooti', () => {
  const c = cust('slash-nov', [
    bill('2026/11', 2000),
    bill('2026-12', 2000, [pay('p-dec', 2000, '2026-12-05')]),
  ]);
  assert.equal(totalOutstandingFigures(c).total, 2000, 'profile 2000');
  assert.equal(dueRow(c)?.outstanding, 2000, 'Due row bhi 2000, ghayab nahi');
  assert.deepEqual(c.bills.map((b) => b.month), ['2026/11', '2026-12'],
    'stored month rewrite nahi hota');
});

test('B27 Due1: dot Nov + baqaya 500 — Due 2500 = profile 2500', () => {
  const c = cust('dot-nov', [
    bill('2026.11', 2000),
    bill('2026-12', 2000, [pay('p-dec2', 2000, '2026-12-05')]),
  ], { manualBaqaya: [{ id: 'MBQ-27', amount: 500, date: '2026-11-10', note: 'Pattern fake' }] });
  assert.equal(totalOutstandingFigures(c).total, 2500);
  const row = dueRow(c);
  assert.equal(row?.outstanding, 2500);
  assert.equal(row?.dueBillDues, 2000);
  assert.equal(row?.manualBaqaya, 500);
});

test('B27 Due1: ek mahina teen shaklon mein ek dafa; 2026/13 kabhi nahi gina', () => {
  const dup = cust('dup-shapes', [
    bill('2026/11', 2000), bill('2026-11', 2000), bill('2026.11', 2000),
    bill('2026-12', 2000, [pay('p-dec3', 2000, '2026-12-05')]),
  ]);
  assert.equal(totalOutstandingFigures(dup).total, 2000);
  assert.equal(dueRow(dup)?.outstanding, 2000, 'duplicate shaklein dugna nahi');
  const bad = cust('bad-month', [
    bill('2026/13', 2000),
    bill('2026-12', 2000, [pay('p-dec4', 2000, '2026-12-05')]),
  ]);
  assert.equal(totalOutstandingFigures(bad).total, 0);
  assert.equal(dueRow(bad), null, '2026/13 Due row nahi banata');
});

test('B27 Due1: slash Nov paid + Dec missing — missing-current due 2000 aata hai', () => {
  const c = cust('slash-paid-missing', [
    bill('2026/11', 2000, [pay('p-nov', 2000, '2026-11-05')]),
  ]);
  const missing = missingCurrentMonthBillDue(
    c, '2026-12', calculatePaymentAllocations({ customers: [c] }));
  assert.equal(missing?.amountCents, 200000, 'missing-current 2000');
  assert.equal(missing?.month, '2026-12');
  const row = dueRow(c);
  assert.equal(row?.outstanding, 2000);
  assert.equal(row?.missingCurrentMonthCents, 200000);
});

test('B27 Due1: slash Dec priced hai to missing-current dugna nahi; dot prior bhi canonical', () => {
  const c = cust('slash-current', [
    bill('2026.11', 2000, [pay('p-nov2', 2000, '2026-11-05')]),
    bill('2026/12', 2000),
  ]);
  assert.equal(missingCurrentMonthBillDue(
    c, '2026-12', calculatePaymentAllocations({ customers: [c] })), null,
  'priced slash current bill allocation ka hai');
  assert.equal(dueRow(c)?.outstanding, 2000, 'sirf Dec bill, dugna nahi');
  // Mahina argument bhi canonical shakl mein qabool hai.
  const missingOnly = cust('slash-arg', [
    bill('2026/11', 2000, [pay('p-nov3', 2000, '2026-11-05')]),
  ]);
  assert.equal(missingCurrentMonthBillDue(
    missingOnly, '2026/12', calculatePaymentAllocations({ customers: [missingOnly] }))?.amountCents,
  200000);
});

test('B27 Due1: owner-insights shared canonicalBillMonth import karta hai, local copy nahi (source pin)', () => {
  const insights = read('owner-insights.js');
  assert.match(insights, /canonicalBillMonth[^}]*\} from '\.\/core\.js'/);
  assert.ok(!insights.includes('function canonicalBillMonth'),
    'local hyphen-only copy ghayab');
  const core = read('core.js');
  const fn = core.slice(core.indexOf('export function missingCurrentMonthBillDue'));
  assert.ok(fn.slice(0, 2500).includes('canonicalBillMonth(bill?.month) === month'),
    'current canonical muqabla');
  assert.ok(fn.slice(0, 2500).includes('canonicalBillMonth(bill.month)'),
    'prior canonical muqabla');
});

// ---------- 2) Card breakdown jama = kul ----------
test('B27 Due2: kul 8800 — named hisay jama 8800, due-now 2800 Collect seam rakam', () => {
  const row = {
    outstandingCents: 880000, outstanding: 8800,
    dueBillDuesCents: 150000, billDuesCents: 550000,
    futureBillCents: 400000, manualBaqayaCents: 50000,
    ticketChargesCents: 50000, boostChargesCents: 30000,
    chargesCents: 80000, installationPendingCents: 200000,
  };
  const breakdown = recoveryCardBreakdown(row);
  assert.deepEqual(breakdown.parts, [
    { kind: 'dueBill', cents: 150000 },
    { kind: 'nextMonth', cents: 400000 },
    { kind: 'manualBaqaya', cents: 50000 },
    { kind: 'ticket', cents: 50000 },
    { kind: 'boost', cents: 30000 },
    { kind: 'installation', cents: 200000 },
  ], 'har hissa ek dafa, Bill satar mein future chhupa nahi (1500, 5500 nahi)');
  assert.equal(breakdown.partsCents, 880000, 'hisay jama 8800');
  assert.equal(breakdown.totalCents, 880000, 'kul 8800');
  assert.equal(breakdown.reconciles, true);
  assert.equal(breakdown.dueNowCents, 280000, 'due-now 2800 alag');
  assert.equal(breakdown.dueNowCents, recoveryCollectSeam(row).dueNowCents,
    'due-now wohi jo Collect seam ki rakam hai');
});

test('B27 Due2: scorer row par bhi wohi hisaab — Dec 1500 + Jan 4000 + baqaya 500 + ticket 500 + boost 300 + installation 2000', () => {
  const c = cust('breakdown-row', [
    bill('2026-12', 1500),
    { ...bill('2027-01', 4000), dueDate: '2027-01-05' },
  ], {
    manualBaqaya: [{ id: 'MBQ-28', amount: 500, date: '2026-11-10', note: 'Pattern fake' }],
    connectionFee: 2000, connectionFeeCollected: 0,
  });
  const charges = new Map([[c.id, {
    ticketCents: 50000, boostCents: 30000,
    arrearsCents: 0, currentCents: 80000, oldestChargeDate: '2026-12-10',
  }]]);
  const row = dueRow(c, charges);
  assert.ok(row, 'row list mein hai');
  assert.equal(row.outstanding, 8800);
  const breakdown = recoveryCardBreakdown(row);
  assert.equal(breakdown.partsCents, 880000);
  assert.equal(breakdown.totalCents, row.outstandingCents);
  assert.equal(breakdown.dueNowCents, 280000);
  assert.deepEqual(breakdown.parts.map((p) => p.kind),
    ['dueBill', 'nextMonth', 'manualBaqaya', 'ticket', 'boost', 'installation']);
});

test('B27 Due2: breakdown satar poori chaudi, naam sachay, purani dugni satrein ghayab (source pin)', () => {
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('recovery-card-breakdown'), 'breakdown container');
  assert.ok(ui.includes('data-breakdown-part'), 'har hissa named part');
  assert.match(ui, /recovery-card-breakdown[^>]*width:100%;box-sizing:border-box/,
    'poori chaudi satar');
  assert.ok(ui.includes('overflow-wrap:anywhere'), '360px RTL par kat-ti nahi');
  assert.ok(ui.includes('text-align:start'), 'RTL start alignment');
  for (const key of [
    'due_breakdown_due_bill', 'due_breakdown_next_month',
    'due_breakdown_manual_baqaya', 'due_breakdown_charges',
    'due_breakdown_due_now', 'due_breakdown_total',
    'due_breakdown_total_all', 'due_next_month_line', 'due_install_line',
  ]) assert.ok(ui.includes(`'${key}'`), key);
  assert.ok(!ui.includes("t('due_total_payable'"),
    '"Total payable" kul ko nahi kehta');
  assert.ok(!ui.includes("t('addpend_breakdown'"),
    'Bill+Additional dugni satar ghayab');
  assert.ok(ui.includes('${breakdownHtml}${installEditor}'),
    'breakdown head ke neechay full-width, amount column mein nahi');
});

// ---------- 3) Reversed adaigi last payment nahi ----------
test('B27 Due3: fully reversed aakhri adaigi skip — us se pehli asal adaigi last hai', () => {
  const c = cust('fully-reversed', [
    bill('2026-11', 2000, [pay('p-old', 1000, '2026-11-05')]),
    bill('2026-12', 2000, [
      pay('p-new', 2000, '2026-12-05'),
      pay('p-rev', -2000, '2026-12-06',
        { reversalLink: { reversesPaymentId: 'p-new', date: '2026-12-06' } }),
    ]),
  ]);
  const latest = latestReceiptFor(c);
  assert.equal(latest?.id, 'p-old');
  assert.equal(latest?.amount, 1000);
  assert.equal(latest?.date, '2026-11-05');
});

test('B27 Due3: sirf fully reversed ho to latest null — confirmation draft nahi banta', () => {
  const c = cust('only-reversed', [
    bill('2026-12', 2000, [
      pay('p-only', 2000, '2026-12-05'),
      pay('p-rev2', -2000, '2026-12-06',
        { reversalLink: { reversesPaymentId: 'p-only', date: '2026-12-06' } }),
    ]),
  ]);
  assert.equal(latestReceiptFor(c), null);
  const details = recoveryDraftDetails(
    { outstanding: 2000, dueBillDuesCents: 200000 }, latestReceiptFor(c), REF);
  assert.equal(details.paymentAmount, undefined);
  assert.equal(createWhatsAppFollowupDraft(
    '03001234567', c, details, 'payment-confirmation'), null,
  'reversed adaigi par confirmation draft kabhi nahi');
});

test('B27 Due3: partial reversal — effective 1500 card/draft dono par, asal 2000 nahi', () => {
  const c = cust('partial-reversed', [
    bill('2026-12', 2000, [
      pay('p-part', 2000, '2026-12-05'),
      pay('p-rev3', -500, '2026-12-06',
        { reversalLink: { reversesPaymentId: 'p-part', date: '2026-12-06' } }),
    ]),
  ]);
  const latest = latestReceiptFor(c);
  assert.equal(latest?.amount, 1500, 'effective rakam 1500');
  assert.equal(latest?.originalAmount, 2000);
  assert.equal(latest?.reversedAmount, 500);
  const details = recoveryDraftDetails(
    { outstanding: 500, dueBillDuesCents: 50000 }, latest, REF);
  assert.equal(details.paymentAmount, 1500);
  const draft = createWhatsAppFollowupDraft(
    '03001234567', c, details, 'payment-confirmation');
  assert.ok(draft?.message.includes('payment of PKR 1,500'),
    'confirmation draft effective 1500 kehta hai');
  assert.ok(!draft.message.includes('payment of PKR 2,000'));
});

test('B27 Due3: ghalat calendar tareekh bahar, voided qaida barqarar, voided reversal nahi kaat-ta', () => {
  const c = cust('bad-date-voided', [
    bill('2026-12', 2000, [
      pay('p-good', 1500, '2026-12-05'),
      pay('p-bad-date', 2000, '2026-02-31'),
      pay('p-voided', 2000, '2026-12-20', { voided: true }),
      pay('p-voided-yes', 2000, '2026-12-21', { voided: 'yes' }),
    ]),
  ]);
  assert.equal(latestReceiptFor(c)?.id, 'p-good',
    '2026-02-31 aur voided dono asal aakhri ko nahi chhupatay');
  const voidedReversal = cust('voided-reversal', [
    bill('2026-12', 2000, [
      pay('p-keep', 2000, '2026-12-05'),
      pay('p-rev-void', -2000, '2026-12-06', {
        voided: true,
        reversalLink: { reversesPaymentId: 'p-keep', date: '2026-12-06' },
      }),
    ]),
  ]);
  assert.equal(latestReceiptFor(voidedReversal)?.amount, 2000,
    'voided reversal kuch nahi kaat-ta, original khara hai');
  const overReversed = cust('over-reversed', [
    bill('2026-12', 2000, [
      pay('p-over', 2000, '2026-12-05'),
      pay('p-rev-over', -3000, '2026-12-06',
        { reversalLink: { reversesPaymentId: 'p-over', date: '2026-12-06' } }),
    ]),
  ]);
  assert.equal(latestReceiptFor(overReversed), null,
    'katauti original par capped — fully reversed hi hai, negative nahi');
});

test('B27 Due3: card/template/toggle ek hi shared helper parhtay hain (source pin)', () => {
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('latestReceiptFor as latestReceiptForCustomer'),
    'profile-ui shared helper import');
  assert.ok(ui.includes('const lastPaid=latestReceiptFor(customer);'),
    'card last-payment satar');
  assert.ok((ui.match(/latestReceiptFor\(customer\)/g) ?? []).length >= 3,
    'card + WhatsApp toggle + template handler teeno');
  const profile = read('profile-ui.js');
  assert.ok(profile.includes('export function latestReceiptFor(customer)'));
  assert.ok(profile.includes('validCalendarDate(payment.date)'),
    'ghalat calendar tareekh bahar');
  assert.ok(profile.includes('isVoidedPayment(payment)'), 'voided qaida');
});

// ---------- 4) Phone satrein validity ----------
test('B27 Due4: landline sirf Call — WhatsApp label nahi, chahe phone ho ya whatsappPhone', () => {
  assert.deepEqual(recoveryPhoneLines({ phone: '0511234567' }),
    [{ kind: 'call', field: 'phone', value: '0511234567' }]);
  assert.deepEqual(
    recoveryPhoneLines({ phone: '03001234567', whatsappPhone: '0511234567' }),
    [
      { kind: 'call-whatsapp', field: 'phone', value: '03001234567' },
      { kind: 'call', field: 'whatsappPhone', value: '0511234567' },
    ],
    'landline whatsappPhone bhi Call hai, wa.me satar nahi');
  assert.equal(recoveryPhoneHref({ kind: 'call', value: '0511234567' }),
    'tel:0511234567');
  assert.equal(recoveryPhoneValidity('0511234567').valid, true);
  assert.equal(recoveryPhoneValidity('0511234567').whatsappCapable, false);
});

test('B27 Due4: naqabil number warning satar — link nahi, edit field maujood, short alternate tel nahi', () => {
  const lines = recoveryPhoneLines({ phone: '0300123', alternatePhone: '12345' });
  assert.deepEqual(lines, [
    { kind: 'invalid', field: 'phone', value: '0300123' },
    { kind: 'invalid', field: 'alternatePhone', value: '12345' },
  ]);
  assert.equal(recoveryPhoneHref(lines[0]), null, 'naqabil ka href nahi');
  assert.equal(recoveryPhoneHref(lines[1]), null, 'short alternate tel link nahi');
  assert.equal(recoveryPhoneHref({ kind: 'alternate', value: '12345' }), null);
  assert.equal(recoveryPhoneHref({ kind: 'whatsapp', value: '0511234567' }), null,
    'landline par wa.me kabhi nahi');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('recovery-phone-invalid'), 'warning satar class');
  assert.ok(ui.includes("'due_phone_invalid'"), 'warning label key');
  assert.ok(ui.includes("'due_phone_invalid_warning'"), 'warning lafz key EN/UR');
  assert.ok(ui.includes('data-recovery-edit-field="${escapeHtml(line.field)}"'),
    'warning satar par edit maujood');
});

test('B27 Due4: valid WhatsApp satar wohi number jo Send draft ka hai', () => {
  const cases = [
    { phone: '03001234567', whatsappPhone: '0321765' },
    { phone: '0511234567', whatsappPhone: '03217654321' },
    { phone: '0300123', whatsappPhone: '03217654321' },
    { phone: '03001234567', whatsappPhone: '03217654321' },
    { phone: '03001234567' },
    { whatsappPhone: '03217654321' },
  ];
  for (const customer of cases) {
    const sendNumber = whatsappPhoneFor(customer);
    const waLines = recoveryPhoneLines(customer)
      .filter((line) => line.kind === 'whatsapp' || line.kind === 'call-whatsapp');
    assert.equal(waLines.length, 1, JSON.stringify(customer));
    assert.equal(recoveryCanonicalPhoneDigits(waLines[0].value),
      recoveryCanonicalPhoneDigits(sendNumber),
      `WhatsApp satar = Send draft number (${JSON.stringify(customer)})`);
    assert.ok(recoveryPhoneValidity(waLines[0].value).whatsappCapable);
  }
});

test('B27 Due4: Batch26 dedupe/wa.me pin barqarar, alternate landline tel:', () => {
  const lines = recoveryPhoneLines({
    phone: '00923001234567', whatsappPhone: '3001234567',
    alternatePhone: '+923001234567',
  });
  assert.deepEqual(lines,
    [{ kind: 'call-whatsapp', field: 'phone', value: '00923001234567' }],
    'ek number har shakl mein ek satar');
  assert.equal(recoveryPhoneHref({ kind: 'whatsapp', value: '03217654321' }),
    'https://wa.me/923217654321');
  assert.equal(recoveryPhoneHref({ kind: 'call', value: '03001234567' }),
    'tel:+923001234567');
  assert.deepEqual(
    recoveryPhoneLines({ phone: '03001234567', alternatePhone: '0511234567' })
      .map((line) => line.kind),
    ['call-whatsapp', 'alternate']);
  assert.equal(recoveryPhoneHref({ kind: 'alternate', value: '0511234567' }),
    'tel:0511234567', 'valid landline alternate dial hota hai');
});
