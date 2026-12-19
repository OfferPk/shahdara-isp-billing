// qc-digital-method-js.test.js — Quick Collect digital-method JS batch.
// Easypaisa parser + digital payments settings + daily method matrix.
// Pattern-fake data only (0300999xxxx family); never real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseEasypaisaEmail, parseEasypaisaCsv, parseEasypaisaAmount,
  parsePakistanDateTime, normalizeEasypaisaPhone, sectionPhone
} from '../easypaisa-parser.js';
import {
  sanitizeDigitalPaymentsSettings, hasConfiguredDigitalPayments,
  formatDigitalPaymentWhatsAppText, formatDigitalPaymentReceiptNote
} from '../digital-payments-settings.js';
import {
  buildDailyMethodMatrix, classifyDailyMatrixPayment, dailyMatrixCsvHeaders
} from '../daily-method-matrix.js';

const HDR = 'Transaction ID,Date & Time,Type,Sender Name,Sender Number,Receiver Name,Receiver Number,Amount (PKR),Fee (PKR),Total (PKR),Direction,Status\n';
const row = (tid, date, amount, fee, total) =>
  `${tid},${date},Transfer,PROBE A,03009998887,PROBE B,03007776665,${amount},${fee},${total},Received,Parsed`;

test('1-3 date: unknown month is not January, Sept works, impossible day/time rejected, AM/PM converted', () => {
  assert.equal(parsePakistanDateTime('13-Xyz-2026').date, '');
  assert.equal(parsePakistanDateTime('13-Sept-2026').date, '2026-09-13');
  assert.equal(parsePakistanDateTime('31-Feb-2026').date, '');
  assert.equal(parsePakistanDateTime('01-Dec-2026 25:00').date, '');
  assert.equal(parsePakistanDateTime('01-Dec-2026, 6:43 PM').time, '18:43:00');
  assert.equal(parsePakistanDateTime('01-Dec-2026 12:05 AM').time, '00:05:00');
  assert.equal(parsePakistanDateTime('13-Oct-2026 14:20:38').datetimeIso, '2026-10-13T14:20:38+05:00');
});

test('4 amount: Urdu digits read, trailing garbage and negatives are not money', () => {
  assert.equal(parseEasypaisaAmount('Rs. ۵۰۰۰'), 5000);
  assert.equal(parseEasypaisaAmount('PKR 15,250.75'), 15250.75);
  assert.equal(parseEasypaisaAmount('5000abc'), null);
  assert.equal(parseEasypaisaAmount('1.2.3'), null);
  assert.equal(parseEasypaisaAmount('-500'), null);
  assert.equal(parseEasypaisaAmount(-500), null);
  assert.equal(parseEasypaisaAmount('Rs 0.00'), 0);
});

test('5-6 phone: 0092 normalises, short/masked absent, section phone boundaries', () => {
  assert.equal(normalizeEasypaisaPhone('00923009998887'), '03009998887');
  assert.equal(normalizeEasypaisaPhone('+92 300 9998887'), '03009998887');
  assert.equal(normalizeEasypaisaPhone('12345'), '');
  assert.equal(normalizeEasypaisaPhone('0300***8887'), '');
  assert.equal(sectionPhone('Account +923009998887'), '03009998887');
  assert.equal(sectionPhone('Acct 9903009998887123'), '');
});

test('7 csv-row template: amount is the money column, not the date or a phone', () => {
  const r = parseEasypaisaEmail(
    '57255283608, 13-Oct-2026 14:20:38, Money Transfer, 03009998887, 03007776665, 5000, 0, 5000',
    { ownerNumber: '03007776665' });
  assert.equal(r.amount, 5000);
  assert.equal(r.fee, 0);
  assert.equal(r.total, 5000);
});

test('8-9 csv import: total mismatch, negative fee and impossible date need review', () => {
  assert.equal(parseEasypaisaCsv(HDR + row('57255283611', '13-Oct-2026', 5000, 0, 9000))[0].status, 'Needs review');
  assert.equal(parseEasypaisaCsv(HDR + row('57255283613', '13-Oct-2026', 5000, -100, 4900))[0].status, 'Needs review');
  assert.equal(parseEasypaisaCsv(HDR + row('57255283612', '99-Oct-2026', 5000, 0, 5000))[0].status, 'Needs review');
  const ok = parseEasypaisaCsv(HDR + row('57255283614', '13-Oct-2026', 5000, 25, 5025))[0];
  assert.equal(ok.status, 'Parsed');
  assert.equal(ok.amount, 5000);
});

test('10 sms: +92 sender number parses to the 03 form', () => {
  const r = parseEasypaisaEmail(
    'You have received Rs. 2000.00 from PROBE SENDER (+923009998887) in your Easypaisa Account. Trx ID: 57255283615 on 13-Oct-2026 15:30:00',
    { ownerNumber: '03007776665' });
  assert.equal(r.senderNumber, '03009998887');
  assert.equal(r.amount, 2000);
  assert.equal(r.direction, 'Received');
});

test('11 key-value email: total mismatch is flagged like the app receipt', () => {
  const kv = [
    'Transaction Successful', 'Transaction ID: 57255283616',
    'Date & Time: 13-Oct-2026 10:00:00', 'Sender Number: 03009998887',
    'Receiver Number: 03007776665', 'Transfer amount: Rs. 5000',
    'Fee: Rs. 0', 'Total: Rs. 9000'
  ].join('\n');
  const r = parseEasypaisaEmail(kv);
  assert.equal(r.parsed, true);
  assert.equal(r.totalMismatch, true);
});

test('12-13 bank account prints on WhatsApp and receipt even without a bank name', () => {
  const s = { ownerAccountTitle: 'Probe Net', ownerAccountNumber: 'PK00PROBE123' };
  assert.ok(formatDigitalPaymentWhatsAppText(s).includes('PK00PROBE123'));
  assert.ok(formatDigitalPaymentReceiptNote(s).includes('PK00PROBE123'));
  const named = { ...s, ownerBankName: 'Probe Bank' };
  assert.ok(formatDigitalPaymentReceiptNote(named).includes('Probe Bank: PK00PROBE123'));
});

test('14-16 settings: newline injection stripped, whitespace is not configured, SVG QR rejected, phones normalised', () => {
  const cleaned = sanitizeDigitalPaymentsSettings({
    ownerRaastId: '03009998887\nFake payment line',
    ownerPhone: '+92 300 9998887',
    ownerQrDataUrl: 'data:image/svg+xml;base64,PHN2Zz4='
  });
  assert.ok(!cleaned.ownerRaastId.includes('\n'));
  assert.equal(cleaned.ownerPhone, '03009998887');
  assert.equal(cleaned.ownerQrDataUrl, '');
  assert.equal(hasConfiguredDigitalPayments({ ownerRaastId: '   ' }), false);
  assert.equal(hasConfiguredDigitalPayments({ ownerRaastId: '03009998887' }), true);
  assert.equal(
    sanitizeDigitalPaymentsSettings({ ownerQrDataUrl: 'data:image/png;base64,iVBORw0KGgo=' }).ownerQrDataUrl,
    'data:image/png;base64,iVBORw0KGgo=');
});

test('17-19 matrix: cash spelling variants are direct, impossible/non-positive payments never count', () => {
  assert.equal(classifyDailyMatrixPayment({ method: ' cash ' }).bucket, 'direct');
  assert.equal(classifyDailyMatrixPayment({ method: 'CASH' }).bucket, 'direct');
  const state = { customers: [{ customerNumber: 1, bills: [{ payments: [
    { id: 'p1', date: '2026-10-31', amount: 1000, method: 'Cash' },
    { id: 'p2', date: '2026-10-32', amount: 9000, method: 'Cash' },
    { id: 'p3', date: '2026-10-05', amount: -500, method: 'Cash' },
    { id: 'p4', date: '2026-10-05', amount: 'abc', method: 'JazzCash' },
    { id: 'p5', date: '2026-10-06', amount: 2000, method: 'Easypaisa' }
  ] }] }] };
  const m = buildDailyMethodMatrix(state, '2026-10');
  assert.equal(m.grandTotalCents, 300000);
  assert.equal(m.totals.receiptCount, 2);
});

test('20 matrix csv: formula-shaped shop name stays a label', () => {
  assert.equal(dailyMatrixCsvHeaders({ shopNames: ['=cmd Shop'] })[2].label, "'=cmd Shop");
  assert.equal(dailyMatrixCsvHeaders({ shopNames: ['Probe Shop'] })[2].label, 'Probe Shop');
});
