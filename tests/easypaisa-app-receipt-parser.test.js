/**
 * easypaisa-app-receipt-parser.test.js - Photo se Hisaab advanced:
 * the Easypaisa app "Transaction Successful" screenshot.
 *
 * The app receipt is NOT an email: labels and values share one line
 * with a single space, and the fields live under "Received by" /
 * "Sent by" / "Charges" section headers with bare "Name" / "Account
 * Number" lines. The old KeyValueTemplate dropped every line of it.
 * The AppReceiptTemplate splits the sections first, then reads each
 * section with free-text regexes.
 *
 * Synthetic fixtures only — the pattern-fake 03012345678 family,
 * fake names and fake TIDs. Never a real customer name, phone,
 * amount or TID from a user screenshot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseEasypaisaEmail,
  splitLabelValueLine,
  splitReceiptSections,
  normalizeReceiptTid,
  normalizeReceiptPhone
} from '../easypaisa-parser.js';

// The exact section layout of an Easypaisa app receipt, with fake data.
const APP_RECEIPT = [
  'Transaction Successful',
  'Transaction ID #12345678901',
  '01-Dec-2026, 6:43 PM',
  'easypaisa Account',
  'You have received money.',
  'Received by',
  'Test Receiver',
  '03012345678',
  'Sent by',
  'Test Sender',
  'PK12EASY****3456',
  'Charges',
  'Amount Rs. 1000.00',
  'Fee Rs. 0.00',
  'Total Amount Rs. 1,000.00'
].join('\n');

test('app receipt: parses TID, amount, date, sender, receiver and direction', () => {
  const txn = parseEasypaisaEmail(APP_RECEIPT);
  assert.equal(txn.parsed, true, 'the app receipt parses');
  assert.equal(txn.template, 'easypaisa_app_receipt', 'the section-aware template fires');
  assert.equal(txn.txnId, '12345678901', 'the # is stripped from the TID');
  assert.equal(txn.amount, 1000, 'the Charges Amount is the money');
  assert.equal(txn.fee, 0, 'the fee reads from Charges');
  assert.equal(txn.total, 1000, 'the Total Amount is the cross-check');
  assert.equal(txn.totalMismatch, false, 'amount + fee equals the total');
  assert.equal(txn.date, '2026-12-01', 'the comma in the date does not break the time part');
  assert.equal(txn.senderName, 'Test Sender', 'the sender name comes from the Sent section');
  assert.equal(txn.senderNumber, '', 'the masked sender account is absent, never garbage');
  assert.equal(txn.senderAccountMasked, true, 'the mask is flagged');
  assert.equal(txn.receiverName, 'Test Receiver', 'the receiver name comes from the Received section');
  assert.equal(txn.receiverNumber, '03012345678', 'the receiver number comes from the Received section');
  assert.equal(txn.direction, 'Received', '"You have received money." is a Received signal');
});

test('app receipt: a Total that disagrees with Amount + Fee is flagged, not silently used', () => {
  const text = APP_RECEIPT.replace('Total Amount Rs. 1,000.00', 'Total Amount Rs. 1,200.00');
  const txn = parseEasypaisaEmail(text);
  assert.equal(txn.parsed, true, 'the receipt still parses');
  assert.equal(txn.amount, 1000, 'the amount stays the Charges Amount');
  assert.equal(txn.total, 1200, 'the printed total is kept as printed');
  assert.equal(txn.totalMismatch, true, 'the mismatch is flagged for the operator to check');
});

test('app receipt: a phone-shaped value in the Charges section is never money', () => {
  const text = APP_RECEIPT.replace('Amount Rs. 1000.00', 'Amount 03012345678');
  const txn = parseEasypaisaEmail(text);
  assert.equal(txn.amount, 1000, 'the phone-shaped Amount falls back to the Total Amount line');
});

test('label-anchored split: single-space label/value pairs parse', () => {
  assert.deepEqual(splitLabelValueLine('Transaction ID #12345678901'), { key: 'transaction id', value: '#12345678901' });
  assert.deepEqual(splitLabelValueLine('Amount Rs. 1000.00'), { key: 'amount', value: 'Rs. 1000.00' });
  assert.deepEqual(splitLabelValueLine('Sender Name: Test Sender'), { key: 'sender name', value: 'Test Sender' });
  assert.deepEqual(splitLabelValueLine('Fee - Rs. 0.00'), { key: 'fee', value: 'Rs. 0.00' });
  // Longest label wins: "Total Amount" beats "Amount".
  assert.deepEqual(splitLabelValueLine('Total Amount Rs. 1,000.00'), { key: 'total amount', value: 'Rs. 1,000.00' });
  // Not a label line: a bare name or number has no label to anchor on.
  assert.equal(splitLabelValueLine('Test Sender'), null);
  assert.equal(splitLabelValueLine('03012345678'), null);
  assert.equal(splitLabelValueLine(''), null);
});

test('label-anchored split: the old KV email still parses through the same branch', () => {
  const email = [
    'Transaction ID: TID-TEST-002',
    'Transaction Type: Money Transfer from Easypaisa',
    'Date: 01 Dec 2026',
    'Sender Name: Test Customer',
    'Sender Number: 03012345678',
    'Receiver Number: 03012345679',
    'Transfer Amount: Rs 3,000'
  ].join('\n');
  const txn = parseEasypaisaEmail(email);
  assert.equal(txn.parsed, true, 'the colon-separated email still parses');
  assert.equal(txn.template, 'easypaisa_key_value_email', 'the email template still fires for emails');
  assert.equal(txn.txnId, 'TID-TEST-002', 'the TID is kept');
  assert.equal(txn.amount, 3000, 'the amount is kept');
});

test('section split: head / received / sent / charges are separated', () => {
  const sections = splitReceiptSections(APP_RECEIPT);
  assert.match(sections.head, /Transaction Successful/, 'the head keeps the title + TID + date');
  assert.match(sections.received, /Test Receiver/, 'the Received section keeps the receiver');
  assert.match(sections.sent, /Test Sender/, 'the Sent section keeps the sender');
  assert.match(sections.charges, /Total Amount/, 'the Charges section keeps the amounts');
  assert.doesNotMatch(sections.received, /Test Sender/, 'the receiver section never leaks the sender');
  assert.doesNotMatch(sections.sent, /Test Receiver/, 'the sender section never leaks the receiver');
});

test('TID normalisation: strips the # prefix and trims', () => {
  assert.equal(normalizeReceiptTid('#12345678901'), '12345678901');
  assert.equal(normalizeReceiptTid('  TID-TEST-003  '), 'TID-TEST-003');
  assert.equal(normalizeReceiptTid(''), '');
});

test('phone normalisation: masked or short numbers are absent, never garbage', () => {
  assert.equal(normalizeReceiptPhone('03012345678'), '03012345678', 'a full 03 number passes');
  assert.equal(normalizeReceiptPhone('PK12EASY****3456'), '', 'a masked account is absent');
  assert.equal(normalizeReceiptPhone('0301234567'), '', 'a 10-digit number is absent');
  assert.equal(normalizeReceiptPhone('923012345678'), '', 'a 92-prefixed number is absent');
  assert.equal(normalizeReceiptPhone(''), '', 'empty stays empty');
});
