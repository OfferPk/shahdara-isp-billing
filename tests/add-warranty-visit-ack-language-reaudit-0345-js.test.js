// Slot4 Add re-audit 0345: warranty-returns + visit-acknowledgement
// + visit-language (20 counted fixes). Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../warranty-returns.js';
import * as A from '../visit-acknowledgement.js';
import * as L from '../visit-language.js';

const rma = (o = {}) => ({ id: 'RMA-001', serial: 'ONU-111', deviceType: 'onu', supplier: 'Supplier A', faultNote: 'No power', rmaReference: 'RMA-9001', dateSent: '2026-01-05', status: 'sent', ...o });
const ack = (o = {}) => ({ id: 'VA-1', visitRef: 'V-101', customer: 'Pattern Fake Customer A', date: '2026-11-02', acknowledged: true, note: 'Work agreed at door', ...o });
const lang = (o = {}) => ({ id: 'VL-1', customer: 'Pattern Fake Customer A', visitDate: '2026-11-08', language: 'Punjabi', note: 'Pattern Fake note', ...o });
const getter = (base, key) => { const o = { ...base }; Object.defineProperty(o, key, { get() { throw new Error('boom'); } }); return o; };

test('warranty zero/placeholder id, serial, supplier refused', () => {
  assert.equal(W.normalizeRma(rma({ id: '0' })), null);
  assert.equal(W.normalizeRma(rma({ serial: 'N/A' })), null);
  assert.equal(W.normalizeRma(rma({ supplier: 'unknown' })), null);
});
test('warranty placeholder replacement/rejection refused', () => {
  assert.equal(W.normalizeRma(rma({ status: 'replaced', replacementSerial: 'unknown' })), null);
  assert.equal(W.normalizeRma(rma({ status: 'rejected', rejectionReason: 'N/A' })), null);
});
test('warranty placeholder reference/connection/fault-note dropped, record kept', () => {
  const r = W.normalizeRma(rma({ rmaReference: 'not-set', connectionId: '0', faultNote: 'unknown' }));
  assert.equal(r.rmaReference, null); assert.equal(r.connectionId, null); assert.equal(r.faultNote, '');
});
test('warranty fullwidth and tatweel device/status read', () => {
  const r = W.normalizeRma(rma({ deviceType: 'ＯＮＵ', status: 'ｓｅｎｔ' }));
  assert.equal(r.deviceType, 'onu'); assert.equal(r.status, 'sent');
  assert.equal(W.normalizeRma(rma({ status: 'se\u0640nt' })).status, 'sent');
});
test('warranty dot dates normalized', () => {
  assert.equal(W.normalizeRma(rma({ dateSent: '2026.01.05' })).dateSent, '2026-01-05');
  assert.equal(W.normalizeRma(rma({ dateSent: '05.01.2026' })).dateSent, '2026-01-05');
});
test('warranty getter rows refused without crash', () => {
  assert.equal(W.normalizeRma(getter(rma(), 'serial')), null);
  assert.equal(W.normalizeRmaList([getter(rma(), 'id'), rma({ id: 'RMA-002' })]).length, 1);
});
test('warranty summary counts clamped to total', () => {
  const s = W.rmaSummaryText({ total: 2, awaiting: 9, byStatus: { sent: 999 } });
  assert.ok(s.includes('2 sent')); assert.ok(!s.includes('999'));
});
test('warranty CSV quoted formula escaped', () => {
  assert.ok(W.rmaCsv([rma({ faultNote: '"=2+2' })]).includes('"\'""=2+2"'));
});
test('warranty upsert keeps the old stored id spelling', () => {
  assert.equal(W.upsertRma([rma({ id: 'RMA-09' })], rma({ id: 'rma-9', faultNote: 'New' }))[0].id, 'RMA-09');
});
test('ack zero/placeholder id, visitRef, customer, note refused', () => {
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ id: '0' })]).length, 0);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ visitRef: 'unknown' })]).length, 0);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ customer: 'not-set' })]).length, 0);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ note: 'N/A' })]).length, 0);
});
test('ack absurd years refused, slash/dot dates normalized, strict validator strict', () => {
  assert.equal(A.validVisitAcknowledgementDate('0001-01-01'), false);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ date: '2026/11/02' })])[0].date, '2026-11-02');
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ date: '02.11.2026' })])[0].date, '2026-11-02');
  assert.equal(A.validVisitAcknowledgementDate('02-11-2026'), false);
});
test('ack tatweel acknowledged and numeric id read', () => {
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ acknowledged: 'y\u0640es' })])[0].acknowledged, true);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ id: 123 })])[0].id, '123');
});
test('ack canonical duplicate visitRef/id compare-only, first spelling kept', () => {
  const l = A.normalizeVisitAcknowledgementList([ack({ visitRef: 'V-09' }), ack({ id: 'VA-2', visitRef: 'v-9' })]);
  assert.equal(l.length, 1); assert.equal(l[0].visitRef, 'V-09');
  assert.equal(A.findVisitAcknowledgement([ack({ id: 'VA-09' })], 'va-9').id, 'VA-09');
});
test('ack getter row skipped, placeholder follow-up/exceptions dropped, CSV quoted formula escaped', () => {
  assert.equal(A.normalizeVisitAcknowledgementList([getter(ack(), 'customer'), ack({ id: 'VA-2', visitRef: 'V-102' })]).length, 1);
  assert.equal(A.normalizeVisitAcknowledgementList([ack({ followups: [{ date: '2026-11-03', note: 'N/A' }] })])[0].followups.length, 0);
  assert.equal(A.visitsWithoutAcknowledgement([ack()], ['N/A', 'V-999']).length, 1);
  assert.ok(A.visitAcknowledgementCsv([ack({ note: '"=2+2' })]).includes('"\'""=2+2"'));
});
test('language zero/placeholder id, customer, language refused; placeholder note cleared', () => {
  assert.equal(L.normalizeVisitLanguage(lang({ id: '0' })), null);
  assert.equal(L.normalizeVisitLanguage(lang({ customer: 'unknown' })), null);
  assert.equal(L.normalizeVisitLanguage(lang({ language: 'N/A' })), null);
  assert.equal(L.normalizeVisitLanguage(lang({ note: 'not-set' })).note, '');
});
test('language absurd years refused, slash/dot dates normalized, strict validator strict', () => {
  assert.equal(L.validVisitLanguageDate('9999-12-31'), false);
  assert.equal(L.normalizeVisitLanguage(lang({ visitDate: '2026/11/08' })).visitDate, '2026-11-08');
  assert.equal(L.normalizeVisitLanguage(lang({ visitDate: '08.11.2026' })).visitDate, '2026-11-08');
  assert.equal(L.validVisitLanguageDate('08-11-2026'), false);
});
test('language fullwidth/tatweel spellings are one language', () => {
  const rows = [lang(), lang({ id: 'VL-2', language: 'Ｐｕｎｊａｂｉ', visitDate: '2026-11-09' }), lang({ id: 'VL-3', language: 'Pun\u0640jabi', visitDate: '2026-11-10' })];
  assert.equal(L.visitLanguagesObserved(rows).length, 1);
});
test('language canonical duplicate id compare-only, first spelling kept, numeric id read', () => {
  const l = L.normalizeVisitLanguageList([lang({ id: 'VL-09' }), lang({ id: 'vl-9', language: 'Urdu' })]);
  assert.equal(l.length, 1); assert.equal(l[0].id, 'VL-09');
  assert.equal(L.normalizeVisitLanguage(lang({ id: 123 })).id, '123');
});
test('language getter and dropped/archived rows ignored without crash', () => {
  assert.equal(L.normalizeVisitLanguageList([getter(lang(), 'customer'), lang({ id: 'VL-2', deleted: true }), lang({ id: 'VL-3', archived: 'yes' })]).length, 0);
});
test('language CSV pipe and quoted formulas escaped', () => {
  assert.ok(L.visitLanguageCsv([lang({ note: '|2+2' })]).includes("'|2+2"));
  assert.ok(L.visitLanguageCsv([lang({ note: '"=2+2' })]).includes('"\'""=2+2"'));
});
