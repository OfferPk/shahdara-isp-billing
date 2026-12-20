// QC duplicate-warning / big-wallet method buttons / bill-month
// selector re-audit JS batch: 20 counted guard fixes. Pattern-fake
// data only; the warning never blocks, a button selects only, and a
// month choice records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePaymentRow,
  normalizeDuplicateWarningSettings,
  findNearDuplicates,
  checkNewPayment,
  formatCents,
  warningHtml,
  warningCsv,
  normalizeAckList,
  upsertAck,
  removeAck,
} from '../duplicate-warning.js';
import {
  bigWalletMethodIsBigMethod,
  bigWalletMethodOtherMethods,
  bigWalletMethodIsOtherMethod,
  bigWalletMethodPressedState,
} from '../big-wallet-method-buttons.js';
import {
  isStrictBillMonth,
  normalizeBillMonthChoice,
  billMonthLabel,
  billMonthSelectOptions,
} from '../bill-month-selector.js';

const E = {
  paymentId: 'P-1', customerId: 'C-1', customerName: 'Pattern Fake',
  billMonth: '2026-10', date: '2026-10-05', amountCents: 150000,
  channel: 'JazzCash', reference: 'TID-100',
};
const C = { customerId: 'C-1', date: '2026-10-05', amountCents: 150000, channel: 'JazzCash', reference: '' };
const m = (payments, candidate, settings = {}) =>
  findNearDuplicates({ payments, candidate, settings }).matches.length;
const OFFERED = ['Cash', 'JazzCash', 'Easypaisa', 'NayaPay', 'Bank Transfer', 'Raast'];

test('1 voided/deleted however disguised never warns', () => {
  assert.equal(m([{ ...E, voided: 'true' }], C), 0);
  assert.equal(m([{ ...E, voided: 'yes' }, { ...E, paymentId: 'P-2', voided: 1 }], C), 0);
  assert.equal(m([{ ...E, status: 'ｖｏｉｄｅｄ' }], C), 0);
  assert.equal(m([{ ...E, deleted: true }, { ...E, paymentId: 'P-2', status: 'deleted' }], C), 0);
});

test('2 customer id canonicalises and a placeholder names nobody', () => {
  assert.equal(m([{ ...E, customerId: 'Ｃ-１' }], C), 1);
  assert.equal(m([{ ...E, customerId: 'C-۰۱' }], C), 1);
  assert.equal(m([{ ...E, customerId: 'unknown' }], { ...C, customerId: 'ＵＮＫＮＯＷＮ' }), 0);
  const html = warningHtml([{ ...normalizePaymentRow({ ...E, customerName: 'unknown' }), reason: 'same-reference' }]);
  assert.ok(html.includes('>C-1'));
});

test('3 channel canonicalises and a placeholder channel never amount-matches', () => {
  assert.equal(m([E], { ...C, channel: 'Jazz Cash' }), 1);
  assert.equal(m([E], { ...C, channel: 'ＪａｚｚＣａｓｈ' }), 1);
  assert.equal(m([E], { ...C, channel: 'jazz_cash' }), 1);
  assert.equal(m([{ ...E, channel: 'unknown' }], { ...C, channel: 'Unknown' }), 0);
});

test('4 reference canonicalises and a placeholder reference never warns', () => {
  assert.equal(m([E], { ...C, amountCents: 1, reference: 'ＴＩＤ-１００' }), 1);
  assert.equal(m([E], { ...C, amountCents: 1, reference: 'TID-۱۰۰' }), 1);
  assert.equal(m([{ ...E, reference: 'unknown', amountCents: 1 }], { ...C, amountCents: 2, reference: 'UNKNOWN' }), 0);
  assert.equal(m([{ ...E, reference: '0000', amountCents: 1 }], { ...C, amountCents: 2, reference: '0000' }), 0);
});

test('5 date canonicalises and an absurd year is not a date', () => {
  assert.equal(m([E], { ...C, date: '２０２６-１０-０５' }), 1);
  assert.equal(m([E], { ...C, date: '\u20662026-10-05\u2069' }), 1);
  assert.equal(normalizePaymentRow({ customerId: 'C-1', date: '9999-01-01', amountCents: 100 }), null);
  assert.equal(normalizePaymentRow({ customerId: 'C-1', date: '２０２６-１０-０５', amountCents: 100 }).date, '2026-10-05');
});

test('6 amount reads grouped, lakh, fullwidth and Arabic-decimal spellings', () => {
  const row = (amount) => normalizePaymentRow({ customerId: 'C-1', date: '2026-10-05', amount });
  assert.equal(row('1,500').amountCents, 150000);
  assert.equal(row('1,00,000').amountCents, 10000000);
  assert.equal(row('１５００').amountCents, 150000);
  assert.equal(row('1500٫50').amountCents, 150050);
  assert.equal(normalizePaymentRow({ customerId: 'C-1', date: '2026-10-05', amountCents: '１５００００' }).amountCents, 150000);
});

test('7 unsafe amount is refused, never guessed', () => {
  const row = (extra) => normalizePaymentRow({ customerId: 'C-1', date: '2026-10-05', ...extra });
  assert.equal(row({ amount: true }), null);
  assert.equal(row({ amount: '' }), null);
  assert.equal(row({ amount: '0x5dc' }), null);
  assert.equal(row({ amount: 0.001 }), null);
  assert.equal(row({ amountCents: 1e15 }), null);
  assert.equal(row({ amountCents: -150000 }), null);
  assert.equal(row({ amountCents: 0 }), null);
});

test('8 bill month canonicalises strict and an invalid month suppresses nothing', () => {
  assert.equal(m([E], { ...C, billMonth: '2026-１０' }), 1);
  assert.equal(m([E], { ...C, billMonth: '2026-13' }), 1);
  assert.equal(normalizePaymentRow({ ...E, billMonth: '\u20662026-10\u2069' }).billMonth, '2026-10');
});

test('9 window is sane and damaged input never crashes the warning', () => {
  assert.deepEqual(normalizeDuplicateWarningSettings({ windowDays: '７' }), { windowDays: 7 });
  assert.deepEqual(normalizeDuplicateWarningSettings({ windowDays: true }), { windowDays: 0 });
  assert.deepEqual(normalizeDuplicateWarningSettings({ windowDays: 1e9 }), { windowDays: 0 });
  const badSettings = Object.defineProperty({}, 'windowDays', { get() { throw Error('x'); } });
  assert.deepEqual(normalizeDuplicateWarningSettings(badSettings), { windowDays: 0 });
  const badRow = Object.defineProperty({ ...E }, 'date', { get() { throw Error('x'); } });
  assert.equal(m([badRow, { ...E, paymentId: 'P-2' }], C), 1);
  const list = [E, { ...E, paymentId: 'P-2' }];
  Object.defineProperty(list, '0', { get() { throw Error('x'); } });
  assert.equal(findNearDuplicates({ payments: list, candidate: C }).matches.length, 1);
});

test('10 self and duplicate rows dedupe canonical, ids sort natural', () => {
  assert.equal(m([E], { ...C, paymentId: 'p-１' }), 0);
  assert.equal(m([E, { ...E, paymentId: 'p-１' }], C), 1);
  const found = findNearDuplicates({ payments: [{ ...E, paymentId: 'P-10' }, { ...E, paymentId: 'P-9' }], candidate: C });
  assert.deepEqual(found.matches.map((x) => x.paymentId), ['P-9', 'P-10']);
});

test('11 placeholder reason never saves and the ack log stays clean', () => {
  assert.equal(checkNewPayment({ payments: [E], candidate: C, overrideReason: 'unknown' }).canSave, false);
  assert.equal(checkNewPayment({ payments: [E], candidate: C, overrideReason: '-' }).canSave, false);
  assert.deepEqual(normalizeAckList([{ id: 'A-1', customerId: 'C-1', reason: 'unknown', matchedPaymentIds: ['P-1'] }]), []);
  assert.deepEqual(
    normalizeAckList([{ id: 'A-1', customerId: 'C-1', reason: 'ok reason', matchedPaymentIds: ['P-1', 'p-１', 'P-1'] }])[0].matchedPaymentIds,
    ['P-1'],
  );
  assert.equal(
    normalizeAckList([{ id: 'A-1', customerId: 'C-1', reason: 'ok reason', matchedPaymentIds: ['P-1'], candidateAmountCents: 1e15, candidateDate: '2026-02-30' }])[0].candidateAmountCents,
    null,
  );
  const ack = { id: 'A-1', customerId: 'C-1', reason: 'first reason', matchedPaymentIds: ['P-1'] };
  assert.equal(upsertAck([ack], { id: 'a-１', customerId: 'C-1', reason: 'second reason', matchedPaymentIds: ['P-2'] }).length, 1);
  assert.equal(removeAck([ack], 'a-１').length, 0);
});

test('12 csv formula cells are text and forged figures print nothing absurd', () => {
  const csv = warningCsv([{ paymentId: 'P-1', customerId: 'C-1', customerName: '=2+2', billMonth: '2026-10', date: '2026-10-05', amountCents: 100, channel: 'Cash', reference: '@x', reason: 'same-reference' }]);
  assert.ok(csv.includes("'=2+2"));
  assert.equal(formatCents(1e21), '—');
  assert.equal(formatCents(150000.5), '—');
  const html = warningHtml([{ customerName: 'Pattern', billMonth: '2026-13', date: '2026-02-30', amountCents: 1e21, channel: 'Cash', reference: 'TID-1', reason: 'forged' }]);
  assert.ok(!html.includes('2026-13'));
});

test('13 big method canonicalises fullwidth, isolate, tatweel and underscore', () => {
  assert.equal(bigWalletMethodIsBigMethod('ＪａｚｚＣａｓｈ'), true);
  assert.equal(bigWalletMethodIsBigMethod('\u2066Jazz\u0640Cash\u2069'), true);
  assert.equal(bigWalletMethodIsBigMethod('Jazz_Cash'), true);
  assert.equal(bigWalletMethodPressedState('ＪａｚｚＣａｓｈ', OFFERED, false).JazzCash, true);
});

test('14 other methods dedupe canonical and labels come back clean', () => {
  assert.deepEqual(
    bigWalletMethodOtherMethods(['Bank Transfer', 'bank-transfer', 'Bank  Transfer', 'Ｂａｎｋ Transfer', 'Raast']),
    ['Bank Transfer', 'Raast'],
  );
  assert.deepEqual(bigWalletMethodOtherMethods(['\u2066Bank Transfer\u2069']), ['Bank Transfer']);
});

test('15 placeholder method is never other, never listed, never cash-pressed', () => {
  assert.deepEqual(bigWalletMethodOtherMethods(['unknown', '-', 'Select method', 'Raast', 'N/A']), ['Raast']);
  assert.equal(bigWalletMethodIsOtherMethod('unknown', ['unknown', 'Cash'], false), false);
  assert.deepEqual(bigWalletMethodPressedState('unknown', OFFERED, true),
    { Cash: false, JazzCash: false, Easypaisa: false, Other: false });
});

test('16 offered check canonicalises and a damaged element skips only itself', () => {
  assert.equal(bigWalletMethodIsOtherMethod('Ｂａｎｋ Transfer', OFFERED, false), true);
  assert.equal(bigWalletMethodIsOtherMethod('bank-transfer', OFFERED, false), true);
  const list = ['Raast', 'Bank Transfer'];
  Object.defineProperty(list, '0', { get() { throw Error('x'); } });
  assert.deepEqual(bigWalletMethodOtherMethods(list), ['Bank Transfer']);
});

test('17 bill month folds fullwidth, hyphen, isolate and tatweel to strict', () => {
  assert.equal(isStrictBillMonth('２０２６-１１'), true);
  assert.equal(isStrictBillMonth('\u20662026－11\u2069'), true);
  assert.equal(normalizeBillMonthChoice('20\u064026-11', '2026-10'), '2026-11');
  assert.equal(billMonthLabel('２０２６-１１'), 'November 2026');
});

test('18 absurd bill-month year is refused and falls back', () => {
  assert.equal(isStrictBillMonth('9999-12'), false);
  assert.equal(isStrictBillMonth('0001-01'), false);
  assert.equal(normalizeBillMonthChoice('9999-12', '2026-11'), '2026-11');
});

test('19 a damaged option element skips only itself', () => {
  const list = ['2026-10', '2026-11'];
  Object.defineProperty(list, '0', { get() { throw Error('x'); } });
  assert.equal(billMonthSelectOptions(list, '2026-11'),
    '<option value="2026-11" selected>November 2026</option>');
});

test('20 options dedupe canonical and a canonical selected month is marked', () => {
  assert.equal(billMonthSelectOptions(['2026-10', '2026-11'], '２０２６-１０'),
    '<option value="2026-10" selected>October 2026</option><option value="2026-11">November 2026</option>');
  assert.equal(billMonthSelectOptions(['2026-10', '２０２６-１０'], '2026-10'),
    '<option value="2026-10" selected>October 2026</option>');
  assert.equal(billMonthSelectOptions(['2026-10'], '9999-12'),
    '<option value="2026-10">October 2026</option>');
});
