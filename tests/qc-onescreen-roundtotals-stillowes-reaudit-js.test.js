import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../quick-collect-one-screen.js';
import * as R from '../quick-collect-round-totals.js';
import * as S from '../quick-collect-still-owes.js';

const START = Date.parse('2026-12-20T00:00:00Z');
const alloc = (map) => ({ forMonth: (_id, m) => ({ balanceDueCents: map[m] ?? 0 }) });

test('1 one-screen amount space grouping validated, damaged refused', () => {
  assert.equal(O.quickCollectOneScreenAmountCents('1 500'), 150000);
  assert.equal(O.quickCollectOneScreenAmountCents('1 50 000'), 15000000);
  assert.equal(O.quickCollectOneScreenAmountCents('1 50 0'), null);
});
test('2 one-screen lakh/hazar word figures, glued suffix refused', () => {
  assert.equal(O.quickCollectOneScreenAmountCents('1.5 lakh'), 15000000);
  assert.equal(O.quickCollectOneScreenAmountCents('۲ لاکھ'), 20000000);
  assert.equal(O.quickCollectOneScreenAmountCents('2 ہزار'), 200000);
  assert.equal(O.quickCollectOneScreenAmountCents('1.5 lakhx'), null);
});
test('3 one-screen Rs: spelling reads, second decimal refused', () => {
  assert.equal(O.quickCollectOneScreenAmountCents('Rs: 1500'), 150000);
  assert.equal(O.quickCollectOneScreenAmountCents('1.2.3'), null);
});
test('4 one-screen keycap and Devanagari digits read', () => {
  assert.equal(O.quickCollectOneScreenAmountCents('1️⃣5️⃣0️⃣0️⃣'), 150000);
  assert.equal(O.quickCollectOneScreenAmountCents('१५००'), 150000);
});
test('5 one-screen compound placeholder is no customer or method', () => {
  assert.equal(O.quickCollectOneScreenCustomerOptions([{ id: 'N/A / نامعلوم', name: 'Fake One' }]).length, 0);
  assert.equal(O.quickCollectOneScreenMethodOptions(['unknown:', 'نامعلوم۔', 'Cash']).length, 1);
});
test('6 one-screen soft-hyphen placeholder and isolate archived skipped', () => {
  assert.equal(O.quickCollectOneScreenCustomerOptions([{ id: 'unk\u00ADnown', name: 'Fake One' }]).length, 0);
  assert.equal(O.quickCollectOneScreenCustomerOptions([{ id: '1', name: 'Fake One', archived: '\u2066yes\u2069' }]).length, 0);
});
test('7 one-screen badge: negative/absurd/sub-paisa dues show no badge', () => {
  assert.equal(O.quickCollectOneScreenComboboxOptionHtml({ value: '1', name: 'Fake One', mohalla: 'Fake', totalDues: -500 }).includes('Paid'), false);
  assert.equal(O.quickCollectOneScreenComboboxOptionHtml({ value: '1', name: 'Fake One', totalDues: 1e15 }).includes('Due'), false);
  assert.equal(O.quickCollectOneScreenComboboxOptionHtml({ value: '1', name: 'Fake One', totalDues: 1500.005 }).includes('Due'), false);
});
test('8 one-screen draft method colon canonicalises', () => {
  const d = O.quickCollectOneScreenDraft({ customerId: '1', amountText: '1500', method: 'Cash:', methods: ['Cash'] });
  assert.equal(d.ok, true);
  assert.equal(d.draft.method, 'Cash');
});
test('9 one-screen draft date-time canonicalises to its day', () => {
  const d = O.quickCollectOneScreenDraft({ customerId: '1', amountText: '1500', method: 'Cash', dateText: '2026/12/20 10:30', month: '2026/12' });
  assert.equal(d.ok, true);
  assert.equal(d.draft.date, '2026-12-20');
  assert.equal(d.draft.month, '2026-12');
  const bad = O.quickCollectOneScreenDraft({ customerId: '1', amountText: '1500', method: 'Cash', dateText: '2026-12-20 25:30' });
  assert.equal(bad.ok, false);
});
test('10 one-screen cents space grouping formats and dues line', () => {
  assert.equal(O.quickCollectOneScreenFormatAmount('150 000'), 'PKR 1,500');
  assert.equal(O.quickCollectOneScreenDuesText('150 000'), 'Total payable: PKR 1,500');
});
test('11 round stamp epoch seconds is the same instant', () => {
  assert.equal(R.roundStampMs(Math.floor(START / 1000)), START);
  assert.equal(R.roundStampMs(String(Math.floor(START / 1000))), START);
});
test('12 round amount space grouping and Rs: read', () => {
  const t = R.quickCollectRoundTotals([
    { id: '1', recordedAt: START, amount: '1 500' },
    { id: '2', recordedAt: START, amount: 'Rs: 500' },
  ], START);
  assert.deepEqual([t.count, t.total], [2, 2000]);
});
test('13 round voided Urdu full stop and colon never count', () => {
  const t = R.quickCollectRoundTotals([
    { id: '1', recordedAt: START, amount: 100, voided: 'ہاں۔' },
    { id: '2', recordedAt: START, amount: 200, status: 'منسوخ۔' },
    { id: '3', recordedAt: START, amount: 300, status: 'voided:' },
  ], START);
  assert.deepEqual([t.count, t.total], [0, 0]);
});
test('14 round compound placeholder ids never dedupe', () => {
  const t = R.quickCollectRoundTotals([
    { id: 'N/A / نامعلوم', recordedAt: START, amount: 100 },
    { id: 'N/A / نامعلوم', recordedAt: START, amount: 200 },
  ], START);
  assert.deepEqual([t.count, t.total], [2, 300]);
});
test('15 round prefixed id dedupes across separator and zeros', () => {
  const t = R.quickCollectRoundTotals([
    { id: 'CUST-013', recordedAt: START, amount: 100 },
    { id: 'cust_13', recordedAt: START, amount: 100 },
  ], START);
  assert.deepEqual([t.count, t.total], [1, 100]);
});
test('16 round accounting and trailing-minus reversals net negative', () => {
  const t = R.quickCollectRoundTotals([
    { id: '1', recordedAt: START, amount: '(500)' },
    { id: '2', recordedAt: START, amount: '200-' },
  ], START);
  assert.equal(t.total, -700);
});
test('17 still-owes compound placeholder id gives no line', () => {
  assert.equal(S.stillOwesCents({ id: 'N/A / نامعلوم', bills: [{ month: '2026-12' }] }, alloc({ '2026-12': 10000 }), 0), null);
});
test('18 still-owes archived/voided Urdu full stop honoured', () => {
  assert.equal(S.stillOwesCents({ id: '1', archived: 'ہاں۔', bills: [{ month: '2026-12' }] }, alloc({ '2026-12': 10000 }), 0), null);
  assert.equal(S.stillOwesCents({ id: '1', bills: [{ month: '2026-12', status: 'منسوخ۔' }] }, alloc({ '2026-12': 10000 }), 0), 0);
});
test('19 still-owes rupees field read separately past damaged/throwing cents', () => {
  assert.equal(S.stillOwesCents({ id: '1', bills: [{ month: '2026-12' }] },
    { forMonth: () => ({ balanceDueCents: 'bad', balanceDue: 1500 }) }, 0), 150000);
  const summary = { balanceDue: 1500 };
  Object.defineProperty(summary, 'balanceDueCents', { get() { throw new Error('damaged'); } });
  assert.equal(S.stillOwesCents({ id: '1', bills: [{ month: '2026-12' }] },
    { forMonth: () => summary }, 0), 150000);
});
test('20 still-owes Arabic decimal formats; forged absurd negative and digit cents', () => {
  assert.equal(S.formatStillOwesAmount('١٥٠٠٫٥'), '1,500.5');
  assert.equal(S.stillOwesLineText({ stillOwed: -1e15 }), '');
  assert.equal(S.stillOwesLineText({ stillOwedCents: '150000' }), 'Bill dues still owed PKR 1,500');
});
