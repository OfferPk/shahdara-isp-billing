// QC big-name / still-owes / remembered-method re-audit pins (20 fixes).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bigNameConfirmFigure, formatBigNameConfirmAmount, bigNameConfirmMohalla,
  bigNameConfirmLine, bigNameConfirmLineText, bigNameConfirmLineHtml,
} from '../quick-collect-big-name-confirm.js';
import {
  stillOwesIsStrictMonth, formatStillOwesAmount, stillOwesCents, stillOwesLineText,
} from '../quick-collect-still-owes.js';
import {
  rememberedPaymentMethod, rememberedPaymentMethodOfPayments,
} from '../remembered-method.js';

const C = { id: 7, name: 'Pattern Fake', mohalla: 'Mohalla A' };
const alloc = (m) => ({ forMonth: (_id, month) => ({ balanceDueCents: m[month] ?? 0 }) });
const M = ['Cash', 'JazzCash', 'Easypaisa'];
const P = (date, id, method, extra = {}) => ({ date, id, method, amount: 1500, ...extra });

test('1 placeholder disguised by fullwidth/tatweel/isolate/soft-hyphen is no name', () => {
  assert.equal(bigNameConfirmLine({ id: 7, name: 'ｕｎｋｎｏｗｎ', customerName: 'Real Pattern' }, 100).name, 'Real Pattern');
  assert.equal(bigNameConfirmLine({ id: 7, name: 'unkn\u0640own', customerName: 'Real Pattern' }, 100).name, 'Real Pattern');
  assert.equal(bigNameConfirmMohalla({ mohalla: '\u2066unknown\u2069', area: 'Area B' }), 'Area B');
  assert.equal(bigNameConfirmLine({ id: 7, name: 'unk\u00adnown', customerName: 'Real Pattern' }, 100).name, 'Real Pattern');
});
test('2 fullwidth/Urdu-digit customer id canonicalises', () => {
  assert.equal(bigNameConfirmLine({ id: '００７', name: 'P' }, 1).customerId, '7');
  assert.equal(bigNameConfirmLine({ id: '۰۰۷', name: 'P' }, 1).customerId, '7');
});
test('3 gone customer however disguised gets no big-name line', () => {
  assert.equal(bigNameConfirmLine({ ...C, archived: 'ｔｒｕｅ' }, 100), null);
  assert.equal(bigNameConfirmLine({ ...C, archived: '\u2066true\u2069' }, 100), null);
  assert.equal(bigNameConfirmLine({ ...C, status: 'archived' }, 100), null);
  assert.equal(bigNameConfirmLine({ ...C, deleted: true }, 100), null);
});
test('4 throwing name/mohalla/archived getters never crash the line', () => {
  assert.equal(bigNameConfirmLine(Object.defineProperty({ id: 7, customerName: 'Real Pattern' }, 'name', { get() { throw Error('x'); } }), 100).name, 'Real Pattern');
  assert.equal(bigNameConfirmLine(Object.defineProperty({ id: 7, name: 'P', area: 'Area B' }, 'mohalla', { get() { throw Error('x'); } }), 100).mohalla, 'Area B');
  assert.equal(bigNameConfirmLine(Object.defineProperty({ ...C }, 'archived', { get() { throw Error('x'); } }), 100), null);
});
test('5 dues figure reads Arabic-decimal/fullwidth/tatweel spellings', () => {
  assert.equal(bigNameConfirmFigure('1500\u066b50'), 1500.5);
  assert.equal(bigNameConfirmFigure('１，５００．５０'), 1500.5);
  assert.equal(bigNameConfirmFigure('15\u064000'), 1500);
});
test('6 dues figure grouping is real and absurd figures are refused', () => {
  assert.equal(bigNameConfirmFigure('1,2,3'), null);
  assert.equal(bigNameConfirmFigure('1,00,000'), 100000);
  assert.equal(bigNameConfirmFigure('999999999999'), null);
  assert.equal(bigNameConfirmFigure(1e12), null);
});
test('7 dues are paisa-exact and absurd dues are omitted, never printed', () => {
  assert.equal(bigNameConfirmLine(C, 0.004).dues, 0);
  assert.ok(bigNameConfirmLineHtml({ name: 'P', mohalla: 'M', dues: 0.004, duesKnown: true }).includes('zero-balance'));
  assert.equal(bigNameConfirmLineText({ name: 'P', mohalla: 'M', dues: 1e15, duesKnown: true }), 'P — M');
  assert.equal(formatBigNameConfirmAmount(1e21), '0');
});
test('8 voided bill status however disguised never counts as dues', () => {
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '2026-01', status: 'ｖｏｉｄｅｄ' }, { month: '2026-02' }] }, alloc({ '2026-01': 10000, '2026-02': 5000 }), 0), 5000);
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '2026-01', status: '\u2066voided\u2069' }] }, alloc({ '2026-01': 10000 }), 0), 0);
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '2026-01', voided: 'tr\u0640ue' }] }, alloc({ '2026-01': 10000 }), 0), 0);
});
test('9 bill month canonicalises fullwidth hyphen/tatweel/isolates', () => {
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '2026\uFF0D01' }] }, alloc({ '2026-01': 10000 }), 0), 10000);
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '20\u064026-01' }] }, alloc({ '2026-01': 10000 }), 0), 10000);
  assert.equal(stillOwesIsStrictMonth('\u20662026-01\u2069'), true);
});
test('10 one damaged bill row skips that row only', () => {
  const bad = {};
  Object.defineProperty(bad, 'month', { get() { throw Error('x'); } });
  assert.equal(stillOwesCents({ id: 7, bills: [bad, { month: '2026-02' }] }, alloc({ '2026-02': 5000 }), 0), 5000);
  const a = [{ month: '2026-01' }, { month: '2026-02' }];
  Object.defineProperty(a, '0', { get() { throw Error('x'); } });
  assert.equal(stillOwesCents({ id: 7, bills: a }, alloc({ '2026-01': 10000, '2026-02': 5000 }), 0), 5000);
});
test('11 still-owes total past the ceiling stays silent', () => {
  assert.equal(stillOwesCents({ id: 7, bills: Array.from({ length: 20 }, (_, i) => ({ month: `20${10 + i}-01` })) }, { forMonth: () => ({ balanceDueCents: 99999999900 }) }, 0), null);
  assert.equal(stillOwesCents({ id: 7, bills: [{ month: '2026-01' }] }, alloc({ '2026-01': 99999999900 }), 99999999900), null);
});
test('12 forged absurd still-owes line prints nothing', () => {
  assert.equal(stillOwesLineText({ stillOwed: 1e15, fullyPaid: false }), '');
  assert.equal(formatStillOwesAmount(1e21), '0');
});
test('13 gone customer gets no still-owes line and id canonicalises', () => {
  assert.equal(stillOwesCents({ id: 7, archived: 'ｔｒｕｅ', bills: [] }, alloc({}), 0), null);
  assert.equal(stillOwesCents({ id: 7, status: 'deleted', bills: [] }, alloc({}), 0), null);
  let seen = '';
  stillOwesCents({ id: '0\u064007', bills: [{ month: '2026-01' }] }, { forMonth: (id) => { seen = id; return { balanceDueCents: 100 }; } }, 0);
  assert.equal(seen, '7');
});
test('14 voided/deleted payment rows never choose the remembered method', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { voided: 'TRUE' })], M), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { voided: 'yes' }), P('2026-03-01', 3, 'Easypaisa', { voided: 1 })], M), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { status: 'voided' }), P('2026-03-01', 3, 'Easypaisa', { deleted: true })], M), 'Cash');
});
test('15 remembered method canonicalises fullwidth/isolate/spaced spellings', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'ＪａｚｚＣａｓｈ')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, '\u2066Jazz\u0640Cash\u2069')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Jazz Cash')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Easy Paisa')], M), 'Easypaisa');
});
test('16 payment date canonicalises and absurd years are never latest', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('２０２６-０２-０１', 2, 'JazzCash')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('\u20662026-02-01\u2069', 2, 'JazzCash')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('9999-01-01', 2, 'JazzCash')], M), 'Cash');
});
test('17 payment amount reads fullwidth/lakh/Arabic-decimal spellings', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { amount: '１５００' })], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-02-01', 2, 'JazzCash', { amount: '1,00,000' })], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-02-01', 2, 'JazzCash', { amount: '1500\u066b50' })], M), 'JazzCash');
});
test('18 sub-paisa/absurd amount row is not a payment to remember', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { amount: 0.001 })], M), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash', { amount: 1e15 })], M), 'Cash');
});
test('19 same-day id order is natural at any width and script', () => {
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 'p-9999999999999', 'Cash'), P('2026-01-01', 'p-10000000000000', 'JazzCash')], M), 'JazzCash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 'p-10', 'Cash'), P('2026-01-01', 'p-９', 'JazzCash')], M), 'Cash');
});
test('20 throwing getters skip the row and a gone customer remembers nothing', () => {
  const a = [P('2026-01-01', 1, 'Cash'), P('2026-02-01', 2, 'JazzCash')];
  Object.defineProperty(a, '1', { get() { throw Error('x'); } });
  assert.equal(rememberedPaymentMethodOfPayments(a, M), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'Cash'), Object.defineProperty(P('2026-02-01', 2, 'JazzCash'), 'date', { get() { throw Error('x'); } })], M), 'Cash');
  assert.equal(rememberedPaymentMethod(Object.defineProperty({}, 'bills', { get() { throw Error('x'); } }), M), null);
  assert.equal(rememberedPaymentMethod({ bills: [Object.defineProperty({}, 'payments', { get() { throw Error('x'); } }), { payments: [P('2026-01-01', 1, 'Cash')] }] }, M), 'Cash');
  const m = ['Cash', 'JazzCash'];
  Object.defineProperty(m, '0', { get() { throw Error('x'); } });
  assert.equal(rememberedPaymentMethodOfPayments([P('2026-01-01', 1, 'JazzCash')], m), 'JazzCash');
  assert.equal(rememberedPaymentMethod({ archived: true, bills: [{ payments: [P('2026-01-01', 1, 'Cash')] }] }, M), null);
});
