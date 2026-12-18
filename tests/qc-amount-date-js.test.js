// Quick Collect amount/date JS batch: overpayment choice, save
// confirmation summary and backdated date chips. Strict cents (no hex/exponent/array
// coercion, Urdu/grouped digits folded), canonical choice/chip/date
// words, damaged labels/formatters/getters never crash or forge a line,
// negative dues invent no extra, unsafe cents refused, small years keep
// their own century. Pattern-fake figures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOverpaymentChoice, overpaymentExtraCents, overpaymentChoiceOf,
  normalizeOverpaymentChoice, overpaymentChoiceLineText, overpaymentChoiceMarkup,
} from '../overpayment-choice.js';
import {
  saveConfirmationMonthLabel, normalizeSaveConfirmationSummary,
  saveConfirmationSummaryLines, saveConfirmationSummaryHtml, saveConfirmationSummaryKey,
} from '../save-confirmation-summary.js';
import {
  isValidPaymentDateKey, paymentDateChipTargets, computePaymentDateChip,
  paymentDateChipForDate, isFuturePaymentDate,
} from '../backdated-payment-helper.js';

test('1 overpayment strict cents: hex/exp/array/object out, Urdu/grouped in', () => {
  for (const a of ['0xE7EF0', '9.5e5', [950000], { valueOf: () => 950000 }, '950_000']) {
    assert.equal(overpaymentExtraCents(900000, a), 0);
  }
  assert.equal(overpaymentExtraCents('۹۰۰۰۰۰', '۹۵۰۰۰۰'), 50000);
  assert.equal(overpaymentExtraCents('900,000', '950,000'), 50000);
});

test('2 overpayment choice word canonical: zero-width/fullwidth/bidi fold', () => {
  assert.equal(isOverpaymentChoice(' Advance\u200b '), true);
  assert.equal(isOverpaymentChoice('ＡＤＶＡＮＣＥ'), true);
  assert.equal(isOverpaymentChoice('\u202eCredit'), true);
  assert.equal(isOverpaymentChoice('advance now'), false);
});

test('3 stored extra strict: bool/array/hex/exp out, Urdu grouped in', () => {
  for (const x of [true, [50000], '0xC350', '5e4']) {
    assert.equal(overpaymentChoiceOf({ overpaymentChoice: { choice: 'advance', extraCents: x } }), null);
  }
  assert.equal(overpaymentChoiceOf({ overpaymentChoice: { choice: 'advance', extraCents: '۵۰٬۰۰۰' } }).extraCents, 50000);
});

test('4 negative dues invent no extra and no choice; zero dues still work', () => {
  assert.equal(overpaymentExtraCents(-100000, 50000), 0);
  assert.equal(normalizeOverpaymentChoice('advance', -100000, 50000), null);
  assert.equal(overpaymentExtraCents(0, 50000), 50000);
});

test('5 unsafe huge cents refused', () => {
  assert.equal(overpaymentExtraCents(0, 1e20), 0);
  assert.equal(overpaymentChoiceOf({ overpaymentChoice: { choice: 'credit', extraCents: 1e20 } }), null);
});

test('6 labels null/object/forge: defaults, no object text, no newline/bidi', () => {
  assert.equal(overpaymentChoiceLineText({ choice: 'advance', extraCents: 50000 }, null), 'Extra PKR 500 as advance');
  const line = overpaymentChoiceLineText({ choice: 'advance', extraCents: 50000 }, { extra: {}, advance: 'x\nFake\u202e' });
  assert.ok(!/object|[\n\u202e]/.test(line));
});

test('7 formatAmount non-function/throwing/object-return falls back', () => {
  assert.equal(overpaymentChoiceLineText({ choice: 'credit', extraCents: 50000 }, {}, 'nope'), 'Extra PKR 500 held as credit');
  assert.equal(overpaymentChoiceLineText({ choice: 'credit', extraCents: 50000 }, {}, () => { throw new Error('x'); }), 'Extra PKR 500 held as credit');
  assert.ok(!/object|[\n\u202e]/.test(overpaymentChoiceMarkup({ overpaymentChoice: { choice: 'credit', extraCents: 50000 } }, {}, () => ({}))));
});

test('8 throwing getters never crash reader, normalize or markup', () => {
  const p = {}; Object.defineProperty(p, 'overpaymentChoice', { get() { throw new Error('x'); } });
  assert.equal(overpaymentChoiceOf(p), null);
  assert.equal(overpaymentChoiceMarkup(p), '');
  const r = {}; Object.defineProperty(r, 'choice', { get() { throw new Error('x'); } });
  assert.equal(normalizeOverpaymentChoice(r, 900000, 950000), null);
});

const entry = (o = {}) => ({
  customerId: 'CUST-1', customerName: 'Customer One', mohalla: 'Mohalla A',
  amount: 3000, amountWords: 'Three thousand', method: 'Cash',
  billMonth: '2026-12', legs: [], ...o,
});

test('9 save-confirmation strict amount: bool/hex/exp/array/object out, Urdu/grouped in', () => {
  for (const a of [true, '0xBB8', '3e3', [3000], { valueOf: () => 3000 }]) {
    assert.equal(normalizeSaveConfirmationSummary(entry({ amount: a })), null);
  }
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: '۳٬۰۰۰' })).amount, 3000);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: '3,000' })).amount, 3000);
});

test('10 save-confirmation text forge: object name/method out, marks stripped, id canonical', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerName: {} })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ method: {} })), null);
  assert.ok(!/[\n\u202e]/.test(normalizeSaveConfirmationSummary(entry({ customerName: 'A\nFake\u202e' })).customerName));
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerId: {} })).customerId, '');
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerId: 7 })).customerId, '7');
});

test('11 save-confirmation month canonical: Urdu/whitespace/fullwidth', () => {
  assert.equal(saveConfirmationMonthLabel('۲۰۲۶-۱۲'), 'December 2026');
  assert.equal(saveConfirmationMonthLabel(' 2026-12 '), 'December 2026');
  assert.equal(normalizeSaveConfirmationSummary(entry({ billMonth: '２０２６-１２' })).billMonth, '2026-12');
});

test('12 save-confirmation legs strict: damaged/non-array legs refuse, Urdu leg in', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: [{ amount: true, method: 'Easypaisa' }] })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: [{ amount: 1000, method: {} }] })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: 'abc' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: [{ amount: '۱٬۰۰۰', method: 'Easypaisa' }] })).legs[0].amount, 1000);
});

test('13 save-confirmation extra/choice strict and canonical', () => {
  for (const x of [true, '0xC350', [50000]]) {
    assert.equal(normalizeSaveConfirmationSummary(entry({ overpaymentExtraCents: x, overpaymentChoice: 'advance' })).overpaymentExtraCents, 0);
  }
  assert.equal(normalizeSaveConfirmationSummary(entry({ overpaymentExtraCents: '۵۰٬۰۰۰', overpaymentChoice: ' Advance\u200b ' })).overpaymentChoice, 'advance');
});

test('14 damaged summary lines/key/html never NaN or crash', () => {
  assert.ok(!JSON.stringify(saveConfirmationSummaryLines(
    { customerName: 'A', mohalla: 'M', amount: 'x', method: 'Cash', billLabel: 'Dec bill', legs: 'abc' })).includes('NaN'));
  const c = { a: 1 }; c.self = c;
  assert.equal(saveConfirmationSummaryKey(c), '');
  const g = {}; Object.defineProperty(g, 'amount', { get() { throw new Error('x'); } });
  assert.equal(saveConfirmationSummaryHtml(g), '');
});

test('15 Urdu/fullwidth digit dates canonical', () => {
  assert.equal(isValidPaymentDateKey('۲۰۲۶-۱۲-۱۹'), true);
  assert.equal(computePaymentDateChip('custom', '2026-12-19', '۲۰۲۶-۱۲-۱۸'), '2026-12-18');
  assert.equal(paymentDateChipForDate('２０２６-１２-１８', '2026-12-19'), 'yesterday');
});

test('16 whitespace/zero-width/bidi around date and today stripped', () => {
  assert.equal(isValidPaymentDateKey(' 2026-12-19\u200b '), true);
  assert.equal(paymentDateChipTargets('\u202e2026-12-19').yesterday, '2026-12-18');
  assert.equal(isFuturePaymentDate(' 2026-12-20 ', '۲۰۲۶-۱۲-۱۹'), true);
});

test('17 chip name canonical: case/separator/camel/fullwidth fold', () => {
  assert.equal(computePaymentDateChip(' Yesterday ', '2026-12-19'), '2026-12-18');
  assert.equal(computePaymentDateChip('PREV_MONTH_END', '2026-12-19'), '2026-11-30');
  assert.equal(computePaymentDateChip('prevMonthEnd', '2026-12-19'), '2026-11-30');
  assert.equal(computePaymentDateChip('ＴＯＤＡＹ', '2026-12-19'), '2026-12-19');
});

test('18 small years keep their century (no 1900s mapping)', () => {
  assert.equal(paymentDateChipTargets('0099-03-01').prevMonthEnd, '0099-02-28');
  assert.equal(paymentDateChipTargets('0001-01-01').yesterday, '0000-12-31');
  assert.equal(computePaymentDateChip('yesterday', '0100-01-01'), '0099-12-31');
});

test('19 targets.today canonical; impossible dates still out', () => {
  assert.equal(paymentDateChipTargets('۲۰۲۶-۱۲-۱۹').today, '2026-12-19');
  assert.equal(isValidPaymentDateKey('۲۰۲۶-۰۲-۳۰'), false);
  assert.equal(isValidPaymentDateKey('2026/12/19'), false);
  assert.equal(computePaymentDateChip('custom', '2026-12-19', '2026-13-01'), null);
});

test('20 overpayment empty formatter and over-long label capped', () => {
  assert.ok(overpaymentChoiceLineText({ choice: 'advance', extraCents: 50000 }, {}, () => '').includes('PKR 500'));
  assert.ok(overpaymentChoiceLineText({ choice: 'advance', extraCents: 50000 }, { extra: 'x'.repeat(300) }).length < 160);
  assert.equal(computePaymentDateChip({}, '2026-12-19'), null);
});
