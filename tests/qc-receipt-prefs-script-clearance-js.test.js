// Quick Collect receipt-preferences / receipt-script /
// pending-clearance-flag JS batch pins. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECEIPT_LANGS, RECEIPT_CHANNELS, sanitizeReceiptLang, sanitizeReceiptChannel,
  receiptLangPreference, receiptChannelPreference, prefersSmsForChannel,
} from '../receipt-preferences.js';
import {
  RECEIPT_SCRIPTS, RECEIPT_URDU_LABELS, RECEIPT_URDU_PREFIXES,
  sanitizeReceiptScript, urduReceiptLabel, applyReceiptScript,
} from '../receipt-script.js';
import {
  PENDING_CLEARANCE_FLAG_TEXT, PENDING_CLEARANCE_ENTRY_FLAG_TEXT,
  pendingClearanceFlagForMethod, pendingClearanceEntryFlagForMethod,
  pendingClearanceFlagForReceipt,
} from '../pending-clearance-flag.js';

test('1 stored prefs: stray space/invisible marks trim, case stays corrupt', () => {
  assert.equal(sanitizeReceiptLang('  urdu\t'), 'urdu');
  assert.equal(sanitizeReceiptChannel('​wa_png‏'), 'wa_png');
  assert.equal(sanitizeReceiptLang('URDU'), null);
});
test('2 channel separator spellings name the same channel', () => {
  assert.equal(sanitizeReceiptChannel('wa-png'), 'wa_png');
  assert.equal(sanitizeReceiptChannel('wa text'), 'wa_text');
  assert.equal(sanitizeReceiptChannel('thermal-58'), 'thermal_58');
  assert.equal(sanitizeReceiptChannel('thermal58'), 'thermal_58');
});
test('3 short language codes map, roman-urdu stays corrupt', () => {
  assert.equal(sanitizeReceiptLang('ur'), 'urdu');
  assert.equal(sanitizeReceiptLang('en'), 'english');
  assert.equal(sanitizeReceiptLang('roman-urdu'), null);
});
test('4 legacy prefersSms spellings mean yes, written false never does', () => {
  assert.equal(receiptChannelPreference({ prefersSms: 'true' }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: 1 }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: 'false' }), null);
  assert.equal(prefersSmsForChannel(null, 'yes'), true);
});
test('5 preference enums are frozen against caller mutation', () => {
  assert.equal(Object.isFrozen(RECEIPT_LANGS), true);
  assert.equal(Object.isFrozen(RECEIPT_CHANNELS), true);
  assert.equal(sanitizeReceiptLang('junk'), null);
});
test('6 a throwing customer getter reads as unset, never crashes', () => {
  const evil = {};
  Object.defineProperty(evil, 'preferredReceiptLang', { get() { throw new Error('boom'); } });
  assert.equal(receiptLangPreference(evil), null);
  const evil2 = {};
  Object.defineProperty(evil2, 'preferredReceiptChannel', { get() { throw new Error('boom'); } });
  assert.equal(receiptChannelPreference(evil2), null);
});
test('7 urduReceiptLabel: prototype keys are not labels, trim works', () => {
  assert.equal(urduReceiptLabel('constructor'), null);
  assert.equal(urduReceiptLabel('toString'), null);
  assert.equal(urduReceiptLabel('  Date / تاریخ  '), 'تاریخ');
});
test('8 dt/strong attributes and whitespace survive relabelling', () => {
  assert.equal(applyReceiptScript('<dt class="lbl"> Date / تاریخ: </dt>', 'urdu'), '<dt class="lbl"> تاریخ: </dt>');
  assert.equal(applyReceiptScript('<dt><strong class="b">Kist:</strong></dt>', 'urdu'), '<dt><strong class="b">قسط:</strong></dt>');
  assert.equal(applyReceiptScript('<dt class="x">Kist 1/3:</dt>', 'urdu'), '<dt class="x">قسط 1/3:</dt>');
});
test('9 a fullwidth colon is preserved', () => {
  assert.equal(applyReceiptScript('<dt>Date / تاریخ：</dt>', 'urdu'), '<dt>تاریخ：</dt>');
});
test('10 article marking: any attribute order/quote style, idempotent', () => {
  assert.ok(applyReceiptScript('<article id="r1" class="sheet receipt-sheet a4"><dt>Kist:</dt></article>', 'urdu').includes('dir="rtl" lang="ur"'));
  assert.ok(applyReceiptScript("<article class='receipt-sheet'><dt>Kist:</dt></article>", 'urdu').includes('receipt-urdu-script'));
  const once = applyReceiptScript('<article class="receipt-sheet"><dt>Kist:</dt></article>', 'urdu');
  assert.equal(applyReceiptScript(once, 'urdu'), once);
});
test('11 script tables are frozen', () => {
  assert.equal(Object.isFrozen(RECEIPT_SCRIPTS), true);
  assert.equal(Object.isFrozen(RECEIPT_URDU_LABELS), true);
  assert.equal(Object.isFrozen(RECEIPT_URDU_PREFIXES), true);
  assert.equal(Object.isFrozen(RECEIPT_URDU_PREFIXES[0]), true);
});
test('12 script aliases ur/nastaliq and invisible marks read as urdu', () => {
  assert.equal(sanitizeReceiptScript('ur'), 'urdu');
  assert.equal(sanitizeReceiptScript(' Nastaliq '), 'urdu');
  assert.equal(sanitizeReceiptScript('​urdu‏'), 'urdu');
});
test('13 pending method: invisible marks and trailing punctuation fold', () => {
  assert.equal(pendingClearanceFlagForMethod('Bank​ Transfer‏'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForMethod('Cheque.'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceEntryFlagForMethod('bank​ transfer'), PENDING_CLEARANCE_ENTRY_FLAG_TEXT);
});
test('14 pending method: Urdu and legacy check spellings flag, hyphen pin holds', () => {
  assert.equal(pendingClearanceFlagForMethod('بینک ٹرانسفر'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForMethod('چیک'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForMethod('Check'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForMethod('bank cheque'), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForMethod('bank-transfer'), '');
});
test('15 receipt/leg alternate method fields are read', () => {
  assert.equal(pendingClearanceFlagForReceipt({ paymentMethod: 'Bank Transfer' }), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + JazzCash',
    splitTender: { legs: [{ method: 'Cash' }, { paymentMethod: 'Cheque' }] },
  }), PENDING_CLEARANCE_FLAG_TEXT);
});
test('16 voided/cancelled receipt or leg never flags', () => {
  assert.equal(pendingClearanceFlagForReceipt({ method: 'Bank Transfer', voided: 'true' }), '');
  assert.equal(pendingClearanceFlagForReceipt({ method: 'Cheque', status: 'cancelled' }), '');
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + Bank Transfer',
    splitTender: { legs: [{ method: 'Cash' }, { method: 'Bank Transfer', voided: true }] },
  }), '');
});
test('17 a zero-money leg or receipt never flags, positive still does', () => {
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + Bank Transfer',
    splitTender: { legs: [{ method: 'Cash', amount: 1000 }, { method: 'Bank Transfer', amount: 0 }] },
  }), '');
  assert.equal(pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: '0' }), '');
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + Bank Transfer',
    splitTender: { legs: [{ method: 'Bank Transfer', amount: 500 }] },
  }), PENDING_CLEARANCE_FLAG_TEXT);
});
test('18 split shapes read; combined method decides only with no legs', () => {
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + Cheque',
    splitTender: { legs: { 1: { method: 'Cash' }, 2: { method: 'Cheque' } } },
  }), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForReceipt({ method: 'Cash + Cheque', splitTender: [{ method: 'Cheque' }] }), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForReceipt({ method: 'Cash + Bank Transfer' }), PENDING_CLEARANCE_FLAG_TEXT);
  assert.equal(pendingClearanceFlagForReceipt({
    method: 'Cash + Bank Transfer',
    splitTender: { legs: [{ method: 'Cash' }, { method: 'JazzCash' }] },
  }), '');
});
