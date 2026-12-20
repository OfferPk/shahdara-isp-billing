// QC denomination-count / cash-reconciliation / cash-in-hand re-audit
// pin (2026-12-20): canonical fullwidth/tatweel spellings, lakh
// grouping, placeholder refusal, absurd-figure cap, throwing-getter
// safety, gone-status and canonical-dedupe guards. Pattern-fake data
// only; every test failed on the pre-batch modules (probe 4/24 orig,
// 24/24 patched, keep-guards included in the probe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDenominationCount, compareDenominationCount, denominationById, denominationCountSummaryText } from '../denomination-count.js';
import { normalizeCashRecon, normalizeCashReconList, lockCashRecon, cashReconCsv } from '../cash-reconciliation.js';
import { normalizeCashReceipt, normalizeCashReceipts, normalizeCashLimitSettings, buildCashInHandStatus } from '../cash-in-hand.js';

const recon = { id: 'CR-FAKE-1', month: '2026-12', ledgerCash: 100000, counted: 60000, deposited: 30000, inHand: 10000, operator: 'Fake Operator', date: '2026-12-31' };
const receipt = { id: 'PAY-FAKE-1', date: '2026-12-20', customerName: 'Fake Customer', collectorName: 'Fake Collector', amount: 1000, method: 'cash' };

test('D1 fullwidth denomination id/hyphen canonical', () => {
  assert.equal(buildDenominationCount({ 'ｎｏｔｅ－１０００': 2 }).total, 2000);
  assert.equal(denominationById('ＮＯＴＥ-500')?.id, 'note-500');
});
test('D2 tatweel/soft-hyphen/underscore id canonical', () => {
  assert.equal(buildDenominationCount([
    { id: 'note\u0640-100', count: 1 },
    { id: 'note\u00ad-50', count: 2 },
    { id: 'coin_5', count: 4 },
  ]).total, 220);
});
test('D3 fullwidth digit count and lakh-grouped expected', () => {
  assert.equal(compareDenominationCount({ 'note-5000': 20 }, '1,00,000').status, 'balanced');
  assert.equal(buildDenominationCount({ 'note-100': '３' }).total, 300);
});
test('D4 absurd denomination handful refused', () => {
  const sheet = buildDenominationCount({ 'note-5000': 100000 });
  assert.equal(sheet.total, 0);
  assert.ok(sheet.invalid.includes('note-5000'));
});
test('D5 absurd expected figure gives no verdict', () => {
  assert.equal(compareDenominationCount({ 'note-100': 1 }, 999999999).status, null);
});
test('D6 throwing count getter is damaged, not a crash', () => {
  const input = {};
  Object.defineProperty(input, 'note-100', { enumerable: true, get() { throw new Error('x'); } });
  assert.equal(buildDenominationCount(input).total, 0);
});
test('D7 bidi controls stripped from ignored-entry labels', () => {
  const sheet = buildDenominationCount({ ['bad\u202Eid']: 1 });
  assert.equal(sheet.invalid.length, 1);
  assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(sheet.invalid[0]));
  assert.ok(!denominationCountSummaryText({ ['bad\u202Eid']: 1 }).includes('\u202E'));
});
test('R1 fullwidth month/date/hyphen canonical', () => {
  const record = normalizeCashRecon({ ...recon, month: '２０２６－１２', date: '２０２６-１２-３１' });
  assert.equal(record?.month, '2026-12');
  assert.equal(record?.date, '2026-12-31');
});
test('R2 lakh-grouped recon amounts read', () => {
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: '1,00,000' })?.ledgerCashCents, 10000000);
});
test('R3 placeholder operator/id refused', () => {
  assert.equal(normalizeCashRecon({ ...recon, operator: 'Ｎ／Ａ' }), null);
  assert.equal(normalizeCashRecon({ ...recon, id: '-' }), null);
  assert.equal(normalizeCashRecon({ ...recon, operator: 'unknown' }), null);
});
test('R4 absurd recon amounts refused', () => {
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: 999999999 }), null);
  assert.equal(normalizeCashRecon({ ...recon, countedCents: 99999999999 }), null);
});
test('R5 throwing operator getter is damaged, not a crash', () => {
  const raw = { ...recon };
  Object.defineProperty(raw, 'operator', { enumerable: true, get() { throw new Error('x'); } });
  assert.equal(normalizeCashRecon(raw), null);
});
test('R6 fullwidth locked status canonical', () => {
  assert.equal(normalizeCashRecon({ ...recon, status: 'ｌｏｃｋｅｄ', lockedDate: '2026-12-31' })?.status, 'locked');
});
test('R7 placeholder explanation cannot lock, canonical dup, fullwidth csv formula defused', () => {
  const diff = { ...recon, counted: 59000, explanation: 'n/a' };
  assert.equal(lockCashRecon([diff], 'CR-FAKE-1', '2026-12-31')[0].status, 'open');
  assert.equal(normalizeCashReconList([recon, { ...recon, id: 'ｃｒ-ｆａｋｅ-1' }]).length, 1);
  assert.ok(cashReconCsv([{ ...recon, operator: '＝2+2' }]).includes("'＝2+2"));
});
test('C1 fullwidth/tatweel cash method counts', () => {
  assert.ok(normalizeCashReceipt({ ...receipt, method: 'ｃａｓｈ' }));
  assert.ok(normalizeCashReceipt({ ...receipt, method: 'ca\u0640sh' }));
});
test('C2 gone statuses and flag variants dropped', () => {
  for (const status of ['refunded', 'bounced', 'failed', 'inactive']) {
    assert.equal(normalizeCashReceipt({ ...receipt, status }), null);
  }
  assert.equal(normalizeCashReceipt({ ...receipt, voided: 'on' }), null);
});
test('C3 placeholder id never dedupes, canonical id dedupes', () => {
  assert.equal(normalizeCashReceipts([{ ...receipt, id: 'N/A' }, { ...receipt, id: '-' }]).length, 2);
  assert.equal(normalizeCashReceipts([receipt, { ...receipt, id: 'ｐａｙ-ｆａｋｅ-1' }]).length, 1);
});
test('C4 absurd receipt amount and limit refused', () => {
  assert.equal(normalizeCashReceipt({ ...receipt, amount: 999999999 }), null);
  assert.equal(normalizeCashLimitSettings({ limit: 999999999 }).limitCents, null);
});
test('C5 throwing amount getter safe, fullwidth date/amount read', () => {
  const raw = { ...receipt };
  Object.defineProperty(raw, 'amount', { enumerable: true, get() { throw new Error('x'); } });
  assert.equal(normalizeCashReceipt(raw), null);
  const fw = normalizeCashReceipt({ ...receipt, date: '２０２６-１２-２０', amount: '１，０００' });
  assert.equal(fw?.amountCents, 100000);
  assert.equal(fw?.date, '2026-12-20');
});
test('C6 handover variant and collector canonical match', () => {
  const handed = buildCashInHandStatus({ receipts: [receipt], settings: { limit: 500 }, date: '2026-12-20', handoverRecorded: 'on' });
  assert.equal(handed.handedOver, true);
  assert.equal(handed.prompt, false);
  const matched = buildCashInHandStatus({ receipts: [receipt], settings: { limit: 500 }, date: '2026-12-20', collector: 'Fake\u0640 Collector' });
  assert.equal(matched.heldCents, 100000);
});
