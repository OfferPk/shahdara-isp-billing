import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validChargeMonth, chargeAmountCents, normalizeChargeSchedule,
  normalizeChargeScheduleList, upsertChargeSchedule, markInstalmentPaid,
  scheduleView, billLineForSchedule, chargeScheduleCsv,
} from '../charge-instalments.js';
import {
  normalizeInstalmentDefault, normalizeInstalmentDefaultList,
} from '../instalment-default.js';
import {
  isValidBillMonth, buildReceivablesAgeing, ageingSummary,
  ageingHtml, ageingCsv,
} from '../receivables-ageing.js';

// Pattern-fake data only.
const S = (o = {}) => ({ id: 'S1', customerId: 'C1', customerName: 'Ayesha', label: 'Install fee', amountCents: 300000, instalmentCount: 3, firstMonth: '2026-11', paidInstalments: [], ...o });
const N = (o = {}) => ({ id: 'D1', scheduleRef: 'S1', dueDate: '2026-11-05', amountMissed: 1000, dateNoted: '2026-11-06', nextStep: 'Call', customer: 'Ayesha', ...o });
const E = (o = {}) => ({ customerId: 'c1', customerName: 'Ayesha', mohalla: 'Bani', billMonth: '2026-11', amount: 500000, ...o });
const getterBomb = (key) => { const g = {}; Object.defineProperty(g, key, { get() { throw new Error('damaged'); } }); return g; };

test('1 charge fullwidth month/count/paid/mark parse, record not dropped', () => {
  const clean = normalizeChargeSchedule(S({ firstMonth: '２０２６-１１', instalmentCount: '３', paidInstalments: ['１'] }));
  assert.equal(clean.firstMonth, '2026-11');
  assert.equal(clean.instalmentCount, 3);
  assert.deepEqual(clean.paidInstalments, [1]);
  assert.deepEqual(markInstalmentPaid(S(), '１').paidInstalments, [1]);
});

test('2 charge exponent/hex count and amount refused', () => {
  assert.equal(normalizeChargeSchedule(S({ instalmentCount: '1e1' })), null);
  assert.equal(chargeAmountCents({ amount: '0x10' }), null);
  assert.equal(chargeAmountCents({ amount: '1e5' }), null);
});

test('3 charge Arabic separator and valid grouping parse, malformed grouping refused', () => {
  assert.equal(chargeAmountCents({ amount: '1٬000' }), 100000);
  assert.equal(chargeAmountCents({ amount: '1,000.50' }), 100050);
  assert.equal(chargeAmountCents({ amount: '1,00,0' }), null);
});

test('4 charge absurd total refused', () => {
  assert.equal(normalizeChargeSchedule(S({ amountCents: undefined, totalCents: 1e15 })), null);
  assert.equal(chargeAmountCents({ amount: 1e13 }), null);
});

test('5 charge damaged cents never resurrect stale amount; string cents parse', () => {
  assert.equal(normalizeChargeSchedule(S({ totalCents: 'junk', amountCents: undefined, amount: 50 })), null);
  assert.equal(normalizeChargeSchedule(S({ amountCents: '300000' })).totalCents, 300000);
});

test('6 charge year 0000 month refused', () => {
  assert.equal(validChargeMonth('0000-01'), false);
  assert.equal(normalizeChargeSchedule(S({ firstMonth: '0000-01' })), null);
});

test('7 charge canonical id duplicate once; upsert customer case variant same', () => {
  assert.equal(normalizeChargeScheduleList([S(), S({ id: 's1' })]).length, 1);
  const merged = upsertChargeSchedule([S()], S({ id: 's1', customerId: 'c1', paidInstalments: [1] }));
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'S1');
  assert.deepEqual(merged[0].paidInstalments, [1]);
});

test('8 charge Urdu current/bill month is due with a bill line, not missed', () => {
  assert.equal(scheduleView(S(), '۲۰۲۶-۱۱').instalments[0].status, 'due');
  assert.equal(billLineForSchedule(S(), '۲۰۲۶-۱۱').index, 1);
});

test('9 charge getter damage safe; placeholder customer name cleaned', () => {
  assert.equal(normalizeChargeSchedule(getterBomb('id')), null);
  assert.equal(normalizeChargeScheduleList([getterBomb('id'), S()]).length, 1);
  assert.equal(normalizeChargeSchedule(S({ customerName: 'N/A' })).customerName, '');
});

test('10 charge CSV fullwidth formula label neutralised; fullwidth placeholder refused', () => {
  assert.match(chargeScheduleCsv([S({ label: '＝cmd' })], '2026-11'), /"'=cmd"/);
  assert.equal(normalizeChargeSchedule(S({ label: 'Ｎ／Ａ' })), null);
});

test('11 default Arabic separator amount parses', () => {
  assert.equal(normalizeInstalmentDefault(N({ amountMissed: '1٬000.50' })).amountMissed, 1000.5);
});

test('12 default placeholder variants refused; placeholder customer cleaned', () => {
  for (const v of ['unknown', 'not-set', '--', 'nil']) {
    assert.equal(normalizeInstalmentDefault(N({ scheduleRef: v })), null, v);
  }
  assert.equal(normalizeInstalmentDefault(N({ customer: 'unknown' })).customer, '');
});

test('13 default getter damage safe, good note survives', () => {
  assert.equal(normalizeInstalmentDefault(getterBomb('id')), null);
  assert.equal(normalizeInstalmentDefaultList([getterBomb('id'), N()]).length, 1);
});

test('14 default soft-hyphen id variant is the same note once', () => {
  assert.equal(normalizeInstalmentDefaultList([N(), N({ id: 'D1\u00ad' })]).length, 1);
});

test('15 ageing grouped/fullwidth/Arabic-separator amount counts, never vanishes', () => {
  assert.equal(buildReceivablesAgeing([E({ amount: '500,000' })], '2026-11').totalOutstanding, 500000);
  assert.equal(buildReceivablesAgeing([E({ amount: '５０００００' })], '2026-11').totalOutstanding, 500000);
  assert.equal(buildReceivablesAgeing([E({ amount: '500٬000' })], '2026-11').totalOutstanding, 500000);
});

test('16 ageing exponent/hex/absurd amount skipped, not counted', () => {
  for (const amount of ['1e5', '0x10', 1e20]) {
    const view = buildReceivablesAgeing([E({ amount })], '2026-11');
    assert.equal(view.totalOutstanding, 0, String(amount));
    assert.equal(view.skippedNonOutstanding, 1, String(amount));
  }
});

test('17 ageing year 0000 unaged with amount kept; fullwidth month valid', () => {
  assert.equal(isValidBillMonth('0000-11'), false);
  const view = buildReceivablesAgeing([E({ billMonth: '0000-11' })], '2026-11');
  assert.equal(view.unagedAmount, 500000);
  assert.equal(view.buckets.threePlus.amount, 0);
  assert.equal(isValidBillMonth('２０２６-１１'), true);
  assert.equal(buildReceivablesAgeing([E({ billMonth: '２０２６-１１' })], '2026-11').buckets.current.amount, 500000);
});

test('18 ageing canonical customer and caller mohalla key group once', () => {
  const view = buildReceivablesAgeing([E(), E({ customerId: 'C1' })], '2026-11');
  assert.equal(view.customerCount, 1);
  assert.equal(view.buckets.current.customers.length, 1);
  const grouped = buildReceivablesAgeing(
    [E({ mohallaKey: 'bani' }), E({ customerId: 'c2', mohallaKey: 'Mohalla BANI' })], '2026-11');
  assert.equal(grouped.mohallaTotals.length, 1);
  assert.equal(grouped.mohallaTotals[0].key, 'BANI');
});

test('19 ageing getter entry skipped safely; bidi name cleaned', () => {
  const view = buildReceivablesAgeing([getterBomb('amount'), E()], '2026-11');
  assert.equal(view.totalOutstanding, 500000);
  const named = buildReceivablesAgeing([E({ customerName: 'Ayesha\u202eX' })], '2026-11');
  assert.equal(named.buckets.current.customers[0].customerName, 'Ayesha X');
});

test('20 ageing tampered view safe; CSV fullwidth formula neutralised', () => {
  const tampered = { valid: true, asOfMonth: '2026-11', buckets: {}, mohallaTotals: null, unaged: null, totalOutstanding: 'junk', billCount: -3, customerCount: 1.5 };
  assert.doesNotThrow(() => ageingHtml(tampered));
  assert.doesNotThrow(() => ageingCsv(tampered, []));
  const summary = ageingSummary({ ...tampered, buckets: { current: { amount: 'x', billCount: -1, customerCount: 0 }, one: {}, two: {}, threePlus: {} } });
  assert.equal(summary.totalOutstanding, 0);
  assert.equal(summary.billCount, 0);
  assert.equal(summary.buckets[0].amount, 0);
  const entry = E({ customerName: '＝cmd' });
  assert.match(ageingCsv(buildReceivablesAgeing([entry], '2026-11'), [entry]), /'=cmd/);
});
