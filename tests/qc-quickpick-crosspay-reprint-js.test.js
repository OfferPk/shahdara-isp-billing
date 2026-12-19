import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStrictRecentQuickPickDate, recentQuickPickEntries, recentQuickPickHtml,
  recentQuickPickMohalla,
} from '../recent-quick-pick.js';
import {
  normalizeCrossPaymentNote, crossPaymentsMadeBy, crossPaymentsMadeSectionHtml,
} from '../cross-payment-note.js';
import {
  normalizeReceiptReprint, findReceiptReprint, reprintCountForReceipt,
  receiptReprintSummary, receiptReprintCsv, receiptReprintHtml, originalReceiptHtml,
} from '../receipt-reprints.js';

// Quick Collect quick-pick / cross-payment / receipt-reprint JS batch.
// Pattern-fake data only.
const cust = (o = {}) => ({ id: 'C1', name: 'Fake One', mohalla: 'Fake Mohalla', customerNumber: 7, ...o });
const tx = (o = {}) => ({ customerId: 'C1', date: '2026-11-10', recordedAt: '2026-11-10T10:00', amount: 1500, paymentId: 'P1', ...o });

test('qp: archived "false" string does not hide an active customer; duplicate usable row wins', () => {
  assert.equal(recentQuickPickEntries([cust({ archived: 'false' })], [tx()], {}).length, 1);
  assert.equal(recentQuickPickEntries([cust({ archived: true }), cust()], [tx()], {}).length, 1);
  assert.equal(recentQuickPickEntries([cust({ archived: 'true' })], [tx()], {}).length, 0);
});

test('qp: voided "true" string never counts as collected-from', () => {
  assert.equal(recentQuickPickEntries([cust()], [tx({ voided: 'true' })], {}).length, 0);
  assert.equal(recentQuickPickEntries([cust()], [tx({ status: 'voided' })], {}).length, 0);
});

test('qp: Urdu-digit date is a strict date and ranks', () => {
  assert.equal(isStrictRecentQuickPickDate('۲۰۲۶-۱۱-۱۰'), true);
  const entries = recentQuickPickEntries([cust()], [tx({ date: '۲۰۲۶-۱۱-۱۰' })], {});
  assert.equal(entries[0].lastCollectedDate, '2026-11-10');
});

test('qp: bidi/control in name is stripped without gluing words', () => {
  const entries = recentQuickPickEntries([cust({ name: 'Fake\u202EOne\nTwo' })], [tx()], {});
  assert.equal(entries[0].name, 'FakeOne Two');
});

test('qp: placeholder mohalla falls back to area; placeholder name never appears', () => {
  assert.equal(recentQuickPickMohalla(cust({ mohalla: 'N/A', area: 'Fake Area' })), 'Fake Area');
  assert.equal(recentQuickPickEntries([cust({ name: 'N/A' })], [tx()], {}).length, 0);
});

test('qp: customerNumber/recordedAt type guards (no #true, no [object Object])', () => {
  const entries = recentQuickPickEntries([cust({ customerNumber: true })], [tx({ recordedAt: {} })], {});
  assert.equal(entries[0].customerNumber, null);
  assert.equal(entries[0].lastCollectedRecordedAt, '');
  assert.ok(!recentQuickPickHtml(entries).includes('#true'));
  assert.equal(recentQuickPickHtml([null, entries[0]]).includes('Fake One'), true);
});

test('qp: negative collected amount is no figure, never PKR -x', () => {
  assert.equal(recentQuickPickEntries([cust()], [tx({ amount: -1500 })], {})[0].collectedCents, null);
});

test('qp: split legs with numeric/string group id sum to the whole collection', () => {
  const entries = recentQuickPickEntries([cust()], [
    tx({ amount: 1000, splitGroupId: 42, paymentId: 'P1' }),
    tx({ amount: 500, splitGroupId: '42', paymentId: 'P2' }),
  ], {});
  assert.equal(entries[0].collectedCents, 150000);
});

test('cp: placeholder payer/relationship never becomes a note', () => {
  assert.equal(normalizeCrossPaymentNote({ payerName: 'N/A' }), null);
  assert.equal(normalizeCrossPaymentNote('unknown'), null);
  assert.equal(normalizeCrossPaymentNote({ payerName: 'Fake Payer', relationship: 'n/a' }).relationship, undefined);
});

test('cp: bidi/control/tab in payer and relationship are cleaned', () => {
  const note = normalizeCrossPaymentNote({ payerName: 'Fake\u202E\t Payer', relationship: 'son\u200Bof' });
  assert.equal(note.payerName, 'Fake Payer');
  assert.equal(note.relationship, 'son of');
});

test('cp: cap never splits a surrogate pair', () => {
  const note = normalizeCrossPaymentNote({ payerName: `${'A'.repeat(99)}😀😀` });
  assert.ok(!/[\uD800-\uDBFF]$/.test(note.payerName));
  assert.equal([...note.payerName].length, 100);
});

test('cp: numeric payerCustomerId is canonical and matches made-by', () => {
  const rows = [{ customerId: 'C1', amount: 1500, date: '2026-11-10', crossPayment: { payerName: 'Fake Payer', payerCustomerId: 42 } }];
  assert.equal(crossPaymentsMadeBy(rows, '42').length, 1);
  assert.equal(crossPaymentsMadeBy(rows, 42).length, 1);
});

test('cp: voided payment is not a payment made for others', () => {
  const rows = [{ customerId: 'C1', amount: 1500, date: '2026-11-10', voided: true, crossPayment: { payerName: 'Fake Payer', payerCustomerId: 'C2' } }];
  assert.equal(crossPaymentsMadeBy(rows, 'C2').length, 0);
});

test('cp: section dedupes the same payment and never prints PKR true', () => {
  const dup = { id: 'P1', customerId: 'C1', customerNumber: 1, customerName: 'Fake One', amount: 1500, date: '2026-11-10', crossPayment: { payerName: 'Fake Payer', payerCustomerId: 'C2' } };
  const section = crossPaymentsMadeSectionHtml({ id: 'C2' }, [dup, { ...dup }]);
  assert.equal((section.match(/<li>/g) || []).length, 1);
  const bad = crossPaymentsMadeSectionHtml({ id: 'C2' }, [{ ...dup, id: 'P2', amount: true }]);
  assert.ok(!bad.includes('PKR true'));
});

test('rr: CSV formula guard on id/operator, CR neutralised before CSV', () => {
  const csv = receiptReprintCsv([{ id: '=R1', receiptNumber: 'REC-1', amount: 100, reprintDate: '2026-11-04', operator: '@Fake', note: 'x\ry' }]);
  assert.ok(csv.includes("'=R1"));
  assert.ok(csv.includes("'@Fake"));
  assert.ok(!csv.includes('\r'));
});

test('rr: operator/note cleaned and capped; single quote escaped in HTML', () => {
  const clean = normalizeReceiptReprint({ id: 'R1', receiptNumber: 'REC-1', amount: 100, reprintDate: '2026-11-04', operator: 'Fake\u202EOp\nLine', note: 'n'.repeat(500) });
  assert.equal(clean.operator, 'FakeOp Line');
  assert.equal(clean.note.length, 200);
  const html = receiptReprintHtml({ id: 'R1', receiptNumber: "REC-'1", amount: 100, reprintDate: '2026-11-04' });
  assert.ok(!html.includes("REC-'1"));
});

test('rr: Urdu-digit receipt number canonical for lookup, summary and find-trim', () => {
  const list = [{ id: 'R1', receiptNumber: 'REC-۱۲۳', amount: 100, reprintDate: '2026-11-04' }];
  assert.equal(reprintCountForReceipt(list, 'REC-123'), 1);
  assert.equal(findReceiptReprint(list, ' R1 ').receiptNumber, 'REC-123');
  const summary = receiptReprintSummary([...list, { id: 'R2', receiptNumber: 'REC-123', amount: 100, reprintDate: '2026-11-05' }]);
  assert.equal(summary.receiptCount, 1);
});

test('rr: originalReceiptHtml tolerates a hand-made view without reprints', () => {
  const html = originalReceiptHtml({ receiptNumber: 'REC-1', amountCents: 10000, reprintCount: 0, lastReprintDate: null });
  assert.ok(html.includes('REC-1'));
  assert.equal(originalReceiptHtml(null), '');
  assert.equal(originalReceiptHtml({ receiptNumber: '', amountCents: 0 }), '');
});
