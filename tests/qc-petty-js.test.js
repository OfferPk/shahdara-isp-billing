// qc-petty-js.test.js — Quick Collect petty-cash/excess-cash batch.
// 20 verified fixes, pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidPettyDate, isValidPettyMonth, normalizeAdvance, normalizeSpend,
  upsertAdvance, recordSpend, buildAdvanceSummaries, closeAdvance,
  pettyCashSummaryText, pettyCashHtml, pettyCashCsv,
} from '../petty-cash.js';
import { excessCashNoteOf, excessCashNoteLineText } from '../excess-cash-note.js';
import { normalizeCashReceipt, sumCashInHand, buildCashInHandStatus } from '../cash-in-hand.js';

const ADV = { id: 'a1', holder: 'Fake Holder', amountGiven: 5000, dateGiven: '2026-11-01' };

test('1 petty hex/exponent/bool/array amount is not a figure', () => {
  for (const amountGiven of ['0x10', '1e3', '0b101', true, [500], '500abc']) {
    assert.equal(normalizeAdvance({ ...ADV, amountGiven }), null, String(amountGiven));
  }
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: 1200.10 }).amountGiven, 1200.1);
});

test('2 petty Urdu/Arabic digit amount reads as typed', () => {
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '۵۰۰۰' }).amountGiven, 5000);
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '٥٠٠٠' }).amountGiven, 5000);
  assert.equal(normalizeSpend({ id: 's1', advanceId: 'a1', date: '2026-11-02', purpose: 'cable', amount: '۱۲۰۰' }).amount, 1200);
});

test('3 petty comma grouping western and lakh, malformed refused', () => {
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '5,000' }).amountGiven, 5000);
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '1,00,000' }).amountGiven, 100000);
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '12,34,567' }).amountGiven, 1234567);
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: '1,0,000' }), null);
});

test('4 petty sub-cent-zero and overflow amounts refused', () => {
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: 0.004 }), null);
  assert.equal(normalizeSpend({ id: 's1', advanceId: 'a1', date: '2026-11-02', purpose: 'x', amount: 0.001 }), null);
  assert.equal(normalizeAdvance({ ...ADV, amountGiven: 1e20 }), null);
});

test('5 petty Urdu date/month normalized to ASCII', () => {
  assert.equal(normalizeAdvance({ ...ADV, dateGiven: '۲۰۲۶-۱۱-۰۱' }).dateGiven, '2026-11-01');
  assert.equal(isValidPettyDate('۲۰۲۶-۰۲-۳۰'), false);
  assert.equal(isValidPettyMonth('۲۰۲۶-۱۱'), true);
});

test('6 closed returnedAmount parses string/Urdu/comma in cents, over-given drops', () => {
  const closed = { ...ADV, status: 'closed', closedDate: '2026-11-05' };
  assert.equal(normalizeAdvance({ ...closed, returnedAmount: '3,800' }).returnedAmount, 3800);
  assert.equal(normalizeAdvance({ ...closed, returnedAmount: '۳۸۰۰' }).returnedAmount, 3800);
  assert.equal(normalizeAdvance({ ...closed, returnedAmount: '3800.999' }).returnedAmount, 3801);
  assert.equal(normalizeAdvance({ ...closed, returnedAmount: 6000 }).returnedAmount, null);
});

test('7 closedDate before dateGiven drops (normalize and close)', () => {
  assert.equal(normalizeAdvance({ ...ADV, status: 'closed', closeReason: 'x', closedDate: '2020-01-01' }).closedDate, null);
  const r = closeAdvance(upsertAdvance([], ADV), [], 'a1', { reason: 'x', closedDate: '2020-01-01' });
  assert.equal(r.closed, true);
  assert.equal(r.advances[0].closedDate, null);
});

test('8 spend before the advance dateGiven is refused', () => {
  const r = recordSpend(upsertAdvance([], ADV), [], { id: 's1', advanceId: 'a1', date: '2026-10-31', purpose: 'cable', amount: 100 });
  assert.equal(r.accepted, false);
  assert.equal(r.spends.length, 0);
});

test('9 duplicate spend id never steals or overwrites a recorded spend', () => {
  const advances = upsertAdvance(upsertAdvance([], ADV), { ...ADV, id: 'a2', holder: 'Fake Two' });
  const existing = [{ id: 's1', advanceId: 'a1', date: '2026-11-02', purpose: 'cable', amount: 100 }];
  const r = recordSpend(advances, existing, { id: 's1', advanceId: 'a2', date: '2026-11-03', purpose: 'moved', amount: 999 });
  assert.equal(r.accepted, false);
  assert.deepEqual(r.spends.map((s) => [s.advanceId, s.amount]), [['a1', 100]]);
});

test('10 upsert never resurrects or rewrites a closed advance', () => {
  const closed = closeAdvance(upsertAdvance([], ADV), [], 'a1', { reason: 'done' }).advances;
  const after = upsertAdvance(closed, { ...ADV, status: 'open', amountGiven: 9000 });
  assert.equal(after[0].status, 'closed');
  assert.equal(after[0].amountGiven, 5000);
  assert.equal(after[0].closeReason, 'done');
});

test('11 closeAdvance survives null options and trims the id', () => {
  assert.equal(closeAdvance(upsertAdvance([], ADV), [], 'a1', null).closed, false);
  assert.equal(closeAdvance(upsertAdvance([], ADV), [], ' a1 ', { reason: 'x' }).closed, true);
});

test('12 close returned parser rejects bool/hex, accepts Urdu/comma', () => {
  const advances = upsertAdvance([], ADV);
  assert.equal(closeAdvance(advances, [], 'a1', { returnedAmount: true, reason: 'x' }).closed, false);
  assert.equal(closeAdvance(upsertAdvance([], { ...ADV, amountGiven: 16 }), [], 'a1', { returnedAmount: '0x10' }).closed, false);
  assert.equal(closeAdvance(advances, [], 'a1', { returnedAmount: '۵٬۰۰۰' }).closed, true);
});

test('13 overspent advance closes with returned 0 plus a reason', () => {
  const advances = upsertAdvance([], { ...ADV, amountGiven: 500 });
  const spends = [{ id: 's1', advanceId: 'a1', date: '2026-11-02', purpose: 'splice', amount: 700 }];
  const r = closeAdvance(advances, spends, 'a1', { returnedAmount: 0, reason: 'owner approved extra' });
  assert.equal(r.closed, true);
  assert.equal(r.advances[0].returnedAmount, 0);
});

test('14 petty CSV defuses formula cells and quotes CR', () => {
  const summaries = buildAdvanceSummaries(upsertAdvance([], { ...ADV, holder: '=cmd\rEVIL' }), []);
  const csv = pettyCashCsv(summaries);
  assert.match(csv, /"'=cmd\rEVIL"/);
  assert.doesNotMatch(csv, /\na1,=cmd/);
});

test('15 petty summary/html/csv survive null and malformed rows', () => {
  assert.match(pettyCashSummaryText(null), /^0 advance/);
  assert.equal(pettyCashHtml([{ holder: 'x' }]), '<p>No advances recorded yet.</p>');
  assert.equal(pettyCashCsv(null).split('\n').length, 1);
  assert.match(pettyCashHtml([{ ...ADV, spent: 0, remaining: 5000, status: 'open' }]), /Fake Holder/);
});

test('16 holder sort is case-insensitive', () => {
  const rows = buildAdvanceSummaries([
    { ...ADV, id: 'a1', holder: 'ali' },
    { ...ADV, id: 'a2', holder: 'Babar' },
  ], []);
  assert.deepEqual(rows.map((r) => r.holder), ['ali', 'Babar']);
});

test('17 excess array note refused, whitespace label falls back', () => {
  const arr = Object.assign([], { purpose: 'advance', extraCents: 500 });
  assert.equal(excessCashNoteOf({ excessCashNote: arr }), null);
  assert.equal(
    excessCashNoteLineText({ purpose: 'advance', extraCents: 50000 }, { extra: '   ' }),
    'Extra PKR 500 as advance',
  );
});

test('18 cash flag variants: isCash 0/no and voided 1/yes drop the receipt', () => {
  const base = { id: 'r1', date: '2026-11-01', amount: 100 };
  for (const patch of [{ isCash: 0 }, { isCash: 'no' }, { voided: 1 }, { voided: 'yes' }, { deleted: '1' }]) {
    assert.equal(normalizeCashReceipt({ ...base, ...patch }), null, JSON.stringify(patch));
  }
  assert.ok(normalizeCashReceipt({ ...base, isCash: true }));
});

test('19 cash lakh grouping reads, internal-space amount refused', () => {
  assert.equal(normalizeCashReceipt({ id: 'r1', date: '2026-11-01', amount: '1,00,000' }).amountCents, 10000000);
  assert.equal(normalizeCashReceipt({ id: 'r1', date: '2026-11-01', amount: '5 00' }), null);
});

test('20 cash null options survive, handoverRecorded string/1 clears prompt', () => {
  assert.deepEqual(sumCashInHand([], null), { heldCents: 0, receiptCount: 0, receipts: [] });
  assert.equal(buildCashInHandStatus(null).prompt, false);
  const status = buildCashInHandStatus({
    receipts: [{ id: 'r1', date: '2026-11-01', amount: 6000 }],
    settings: { limit: 5000 }, handoverRecorded: 'true', date: '2026-11-01',
  });
  assert.equal(status.handedOver, true);
  assert.equal(status.prompt, false);
  assert.equal(status.heldCents, 0);
});
