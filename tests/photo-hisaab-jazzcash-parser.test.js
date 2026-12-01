/**
 * photo-hisaab-jazzcash-parser.test.js - JazzCash receipt text parser.
 *
 * Mirrors the Easypaisa parser's result shape so JazzCash screenshots
 * auto-record through the same inbox path. Fake data only — the
 * pattern-fake 03012345678 family and TID-TEST-001 — never a real
 * phone, amount or TID from a user screenshot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseJazzCashText,
  parseJazzCashTexts,
  findDateInText
} from '../jazzcash-parser.js';

const KEY_VALUE_RECEIPT = [
  'JazzCash',
  'Trx ID: TID-TEST-001',
  'Amount: Rs 3,000',
  'From: 03012345678',
  'To: 03012345679',
  'Date: 01 Dec 2026'
].join('\n');

const SMS_RECEIPT = 'JazzCash: Rs 3,000 received from 03012345678. Trx ID: 987654321. Date: 01 Dec 2026.';

test('key-value receipt parses txn, amount, phones and date', () => {
  const txn = parseJazzCashText(KEY_VALUE_RECEIPT);
  assert.equal(txn.parsed, true);
  assert.equal(txn.status, 'Parsed');
  assert.equal(txn.txnId, 'TID-TEST-001');
  assert.equal(txn.amount, 3000);
  assert.equal(txn.date, '2026-12-01');
  assert.equal(txn.senderNumber, '03012345678');
  assert.equal(txn.receiverNumber, '03012345679');
  assert.equal(txn.fee, 0);
  assert.equal(txn.total, 3000);
});

test('SMS one-liner parses as Received with the sender from "received from"', () => {
  const txn = parseJazzCashText(SMS_RECEIPT);
  assert.equal(txn.parsed, true);
  assert.equal(txn.txnId, '987654321');
  assert.equal(txn.amount, 3000);
  assert.equal(txn.senderNumber, '03012345678');
  assert.equal(txn.direction, 'Received');
  assert.equal(txn.date, '2026-12-01');
});

test('SMS "sent to" parses as Sent with the receiver first', () => {
  const txn = parseJazzCashText('JazzCash: Rs 3,000 sent to 03012345679. Trx ID: 987654322. Date: 01 Dec 2026.');
  assert.equal(txn.parsed, true);
  assert.equal(txn.direction, 'Sent');
  assert.equal(txn.receiverNumber, '03012345679');
  assert.equal(txn.senderNumber, '');
});

test('direction follows the owner number when one is given', () => {
  const received = parseJazzCashText(KEY_VALUE_RECEIPT, { ownerNumber: '03012345679' });
  assert.equal(received.direction, 'Received');
  const sent = parseJazzCashText(KEY_VALUE_RECEIPT, { ownerNumber: '03012345678' });
  assert.equal(sent.direction, 'Sent');
});

test('unparseable input is Needs review, never a throw', () => {
  for (const bad of ['', '   ', 'hello world', 'JazzCash: no numbers here']) {
    const txn = parseJazzCashText(bad);
    assert.equal(txn.parsed, false);
    assert.equal(txn.status, 'Needs review');
    assert.equal(txn.amount, null);
  }
  const noAmount = parseJazzCashText('JazzCash\nTrx ID: TID-TEST-001\nFrom: 03012345678');
  assert.equal(noAmount.parsed, false);
});

test('parseJazzCashTexts handles arrays and multi-record strings', () => {
  const many = parseJazzCashTexts([KEY_VALUE_RECEIPT, SMS_RECEIPT]);
  assert.equal(many.length, 2);
  assert.equal(many[0].txnId, 'TID-TEST-001');
  assert.equal(many[1].txnId, '987654321');
  const joined = parseJazzCashTexts(`${SMS_RECEIPT} JazzCash: Rs 1,000 received from 03012345678. Trx ID: 987654323. Date: 02 Dec 2026.`);
  assert.equal(joined.length, 2);
  assert.equal(joined[1].txnId, '987654323');
  assert.deepEqual(parseJazzCashTexts(null), []);
  assert.deepEqual(parseJazzCashTexts(''), []);
});

test('findDateInText finds DD-MMM-YYYY, ISO and DD-MM-YYYY dates', () => {
  assert.equal(findDateInText('paid on 01 Dec 2026 at noon').date, '2026-12-01');
  assert.equal(findDateInText('2026-12-01 10:30').date, '2026-12-01');
  assert.equal(findDateInText('01-12-2026').date, '2026-12-01');
  assert.equal(findDateInText('no date here').date, '');
});
