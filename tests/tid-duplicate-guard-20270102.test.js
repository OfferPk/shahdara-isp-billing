// Chief Gemini HAAN 2027-01-02 (21:01): Payment TID duplicate
// guard. Duplicate audit: TID warning pehle se QC dono legs,
// profile, correction aur reassign par thi, advance/inbox sakht
// rok thay — magar faisla kahin ginna nahi jata tha aur Field
// Mode voice payment par jaanch thi hi nahi. Asal gap: TID
// faislay ki aggregate mahina ginti board/CSV mein, aur voice
// raastay par warning. Pattern-fake sirf, asal data kabhi nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeDuplicateGuardLog, recordDuplicateGuardOutcome,
  recordDuplicateTidDecision, duplicateGuardBoard,
  duplicateGuardBoardHtml, duplicateGuardCsv,
} from '../duplicate-payment-guard.js';
import { findDuplicatePaymentReference } from '../core.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('TID faisla aggregate log mein: stopped/confirmed, tareeqa group, roki raqam', () => {
  let log = recordDuplicateGuardOutcome([], {
    outcome: 'stopped',
    duplicate: { kind: 'tid', amount: 1500, method: 'Easypaisa', date: '2027-01-02' },
  });
  log = recordDuplicateGuardOutcome(log, {
    outcome: 'confirmed',
    duplicate: { kind: 'tid', amount: 2000, method: 'JazzCash', date: '2027-01-03' },
  });
  assert.equal(log.length, 1);
  assert.equal(log[0].month, '2027-01');
  assert.equal(log[0].tid, 2);
  assert.equal(log[0].stopped, 1);
  assert.equal(log[0].confirmed, 1);
  assert.equal(log[0].stoppedCents, 150000);
  assert.equal(log[0].easypaisa, 1);
  assert.equal(log[0].jazzcash, 1);
  assert.equal(log[0].recent, 0);
  assert.equal(log[0].sameday, 0);
});

test('purani log satar (tid khana nahi) imaandari se 0 parhti hai, kharab tid satar girti hai', () => {
  const old = normalizeDuplicateGuardLog([
    { month: '2026-12', stopped: 3, confirmed: 1, stoppedCents: 450000, cash: 4, easypaisa: 0, jazzcash: 0, other: 0, recent: 1, sameday: 3 },
  ]);
  assert.equal(old[0].tid, 0);
  assert.equal(old[0].stopped, 3);
  const bad = normalizeDuplicateGuardLog([
    { month: '2027-01', stopped: 1, confirmed: 0, stoppedCents: 0, cash: 0, easypaisa: 1, jazzcash: 0, other: 0, recent: 0, sameday: 0, tid: -2 },
  ]);
  assert.equal(bad.length, 0);
});

test('recordDuplicateTidDecision: TID ya customer pehchan log mein kabhi nahi', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  assert.equal(recordDuplicateTidDecision(
    { amount: 1500, method: 'Easypaisa', date: '2027-01-02', transactionId: 'FAKE-TID-999', customerName: 'Fake Naam' },
    false, storage), true);
  const raw = [...store.values()].join(' ');
  assert.ok(!raw.includes('FAKE-TID-999'), 'TID log mein nahi');
  assert.ok(!raw.includes('Fake Naam'), 'customer naam log mein nahi');
  const log = JSON.parse(raw);
  assert.equal(log[0].tid, 1);
  assert.equal(log[0].stopped, 1);
});

test('board aur CSV mein TID ginti aggregate, zaati data nahi', () => {
  const log = recordDuplicateGuardOutcome([], {
    outcome: 'stopped',
    duplicate: { kind: 'tid', amount: 1500, method: 'Easypaisa', date: '2027-01-02' },
  });
  const board = duplicateGuardBoard(log, '2027-01');
  assert.equal(board.current.tid, 1);
  const html = duplicateGuardBoardHtml(board, { tid: 'Duplicate TID warnings' });
  assert.ok(html.includes('Duplicate TID warnings'));
  const csv = duplicateGuardCsv(log);
  assert.ok(csv.split('\n')[0].endsWith('duplicateTid'));
  assert.ok(csv.split('\n')[1].endsWith(',1'));
});

test('core finder: wohi TID doosray account par milti hai, voided par nahi', () => {
  const state = { customers: [
    { id: 'fake-1', customerNumber: 101, name: 'Fake One', bills: [
      { month: '2027-01', payments: [{ id: 'p1', date: '2027-01-02', amount: 1500, method: 'Easypaisa', transactionId: 'FAKE-TID-111' }] },
    ] },
    { id: 'fake-2', customerNumber: 102, name: 'Fake Two', bills: [
      { month: '2027-01', payments: [{ id: 'p2', date: '2027-01-02', amount: 900, method: 'JazzCash', transactionId: 'FAKE-TID-222', voided: 'yes' }] },
    ] },
  ] };
  const dup = findDuplicatePaymentReference(state, 'fake-tid-111');
  assert.equal(dup.customerId, 'fake-1');
  assert.equal(findDuplicatePaymentReference(state, 'FAKE-TID-222'), null);
  assert.equal(findDuplicatePaymentReference(state, ''), null);
});

test('har warning satah faisla ginti mein bhejti hai, Field Mode voice par jaanch hai', () => {
  const qc = read('nav-quick-collect.js');
  assert.ok((qc.match(/recordDuplicateTidDecision/g) || []).length >= 6,
    'QC leg1/leg2 proceed+cancel, fallback aur toast rok');
  const app = read('app.js');
  assert.ok(app.includes('recordDuplicateTidDecision(meta, answer'));
  assert.ok(app.includes("tid: t('dupboard_tid')"));
  const field = read('field-mode.js');
  assert.ok(field.includes('findDuplicatePaymentReference(state, voiceTxnId)'));
  assert.ok(field.includes('recordDuplicateTidDecision({ amount: values.amount'));
  const reassign = read('payment-method-reassign.js');
  assert.ok(reassign.includes('onDuplicatePrompt(transactionId, dup, { amount: found.payment.amount'));
});

test('i18n dupboard_tid EN/UR dono mein', () => {
  assert.ok(TRANSLATIONS.en.dupboard_tid);
  assert.ok(TRANSLATIONS.ur.dupboard_tid);
});
