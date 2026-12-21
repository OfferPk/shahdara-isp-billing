import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dormant-checkin.js';
import * as E from '../exit-reasons.js';
import * as F from '../farewell-note.js';

// Slot 7 Customers dormant trio re-audit 2, 2026-12-21: 20 counted
// fixes (7 dormant + 7 exit + 6 farewell). Pattern-fake fixtures only;
// stored ids and notes are never rewritten.
const dc = (o = {}) => ({ id: 'DC-1', customerId: 'Cust A', mohalla: 'Bani', paidUp: true, contactDate: '2026-06-01', ...o });
const er = (o = {}) => ({ customerId: 'C-1', customerName: 'Cust A', mohalla: 'Bani', reason: 'price', note: 'dummy note', recordedDate: '2026-12-05', ...o });
const fw = (o = {}) => ({ id: 'FW-1', customer: 'Cust A', date: '2026-11-08', message: 'Kind farewell words.', returnInvited: 'yes', ...o });

test('1 dormant compound placeholder refused, mohalla emptied, real name kept', () => {
  assert.equal(D.normalizeDormantCustomer(dc({ customerId: 'Unknown / N/A' })), null);
  assert.equal(D.normalizeDormantCustomer(dc({ mohalla: 'Unknown / N/A' })).mohalla, '');
  assert.equal(D.normalizeDormantCustomer(dc({ mohalla: 'Noor Nagar' })).mohalla, 'Noor Nagar');
});
test('2 dormant slash/dot record dates and today canonicalised, impossible still refused', () => {
  assert.equal(D.dormantCheckinList([dc()], { silenceDays: 90 }, '2026/12/21').length, 1);
  assert.equal(D.dormantSilentDays(dc(), '2026.12.21'), 203);
  assert.equal(D.normalizeDormantCustomer(dc({ contactDate: '2026/06/01' })).contactDate, '2026-06-01');
  assert.equal(D.normalizeDormantCustomer(dc({ visitDate: '2026.06.02' })).visitDate, '2026-06-02');
  assert.equal(D.normalizeDormantCustomer(dc({ contactDate: '2026/02/30' })).contactDate, '');
  assert.equal(D.markDormantContacted([dc()], 'DC-1', '2026/12/20')[0].contactDate, '2026-12-20');
});
test('3 dormant datetime contact date part kept', () => {
  assert.equal(D.normalizeDormantCustomer(dc({ contactDate: '2026-06-01T10:30:00' })).contactDate, '2026-06-01');
});
test('4 dormant punctuated/synonym paidUp recognised, unpaid not', () => {
  assert.equal(D.normalizeDormantCustomer(dc({ paidUp: 'Yes!' })).paidUp, true);
  assert.equal(D.normalizeDormantCustomer(dc({ paidUp: 'paid-up' })).paidUp, true);
  assert.equal(D.normalizeDormantCustomer(dc({ paidUp: 'unpaid' })).paidUp, false);
});
test('5 dormant decorated silenceDays parsed, hex still fallback', () => {
  assert.equal(D.normalizeDormantSettings({ silenceDays: '30 days' }).silenceDays, 30);
  assert.equal(D.normalizeDormantSettings({ silenceDays: '1,000' }).silenceDays, 1000);
  assert.equal(D.normalizeDormantSettings({ silenceDays: '0x1e' }).silenceDays, 90);
});
test('6 dormant settings throwing getter guarded', () => {
  const bad = {}; Object.defineProperty(bad, 'silenceDays', { get() { throw new Error('x'); } });
  assert.equal(D.normalizeDormantSettings(bad).silenceDays, 90);
  assert.equal(typeof D.dormantCheckinSummaryText([dc()], bad, '2026-12-21'), 'string');
});
test('7 dormant zero id/customerId refused', () => {
  assert.equal(D.normalizeDormantCustomer(dc({ id: '0' })), null);
  assert.equal(D.normalizeDormantCustomer(dc({ customerId: 0 })), null);
});
test('8 exit compound placeholder refused/emptied/unassigned', () => {
  assert.equal(E.normalizeExitRecord(er({ customerId: 'Unknown / N/A' })), null);
  const r = E.normalizeExitRecord(er({ customerName: 'Unknown / N/A', mohalla: 'None / TBD', note: 'N/A / unknown' }));
  assert.equal(r.customerName, ''); assert.equal(r.mohalla, ''); assert.equal(r.note, '');
  assert.equal(E.canonicalExitMohalla('Unknown / N/A').key, '__unassigned__');
  assert.equal(E.buildMonthlyExitView([], [{ id: 'Unknown / N/A', name: 'Cust X' }], '2026-12').noReason.total, 0);
});
test('9 exit slash/dot/datetime date and slash month canonicalised, validators strict', () => {
  assert.equal(E.normalizeExitRecord(er({ recordedDate: '2026/12/05' })).recordedDate, '2026-12-05');
  assert.equal(E.normalizeExitRecord(er({ recordedDate: '2026.12.06' })).recordedDate, '2026-12-06');
  assert.equal(E.normalizeExitRecord(er({ recordedDate: '2026-12-05T09:00:00' })).recordedDate, '2026-12-05');
  assert.equal(E.normalizeExitRecord(er({ recordedDate: '2026/02/30' })), null);
  assert.equal(E.buildMonthlyExitView([er()], [], '2026/12').totals.total, 1);
  assert.equal(E.exitFilename('2026/12'), 'exit-reasons-2026-12.csv');
  assert.equal(E.validExitMonth('2026/12'), null);
});
test('10 exit punctuated and label reason recognised', () => {
  assert.equal(E.normalizeExitRecord(er({ reason: 'Repeated faults!' })).reason, 'repeated_faults');
  assert.equal(E.normalizeExitRecord(er({ reason: 'Price too high' })).reason, 'price');
  assert.equal(E.normalizeExitRecord(er({ reason: 'Competitor offer' })).reason, 'competitor');
});
test('11 exit mohalla alias punctuated resolves', () => {
  assert.equal(E.canonicalExitMohalla('Mohalla Bani.').key, 'BANII');
  assert.equal(E.canonicalExitMohalla('Bani!').key, 'BANII');
});
test('12 exit forged summary total capped to reason sum', () => {
  const v = E.buildMonthlyExitView([er()], [], '2026-12');
  v.totals.total = 999;
  assert.match(E.exitSummaryText(v), /: 1 exit/);
  assert.match(E.exitHtml(v), /: 1 exit/);
});
test('13 exit summary/html/csv throwing getter guarded', () => {
  const bad = { month: '2026-12' };
  Object.defineProperty(bad, 'totals', { get() { throw new Error('x'); } });
  assert.equal(typeof E.exitSummaryText(bad), 'string');
  assert.equal(typeof E.exitHtml(bad), 'string');
  assert.equal(typeof E.exitCsv(bad), 'string');
  const rec = {}; Object.defineProperty(rec, 'customerName', { get() { throw new Error('x'); } });
  assert.equal(typeof E.exitHtml({ month: '2026-12', totals: { total: 1 }, byReason: [], byMohalla: [], monthRecords: [rec], noReason: { total: 0, customers: [] } }), 'string');
});
test('14 exit zero customerId refused', () => {
  assert.equal(E.normalizeExitRecord(er({ customerId: '0' })), null);
});
test('15 farewell compound placeholder customer/message/id refused, real compound kept', () => {
  assert.equal(F.normalizeFarewellNote(fw({ customer: 'Unknown / N/A' })), null);
  assert.equal(F.normalizeFarewellNote(fw({ message: 'None / TBD' })), null);
  assert.equal(F.normalizeFarewellNote(fw({ id: 'Unknown / N/A' })), null);
  assert.notEqual(F.normalizeFarewellNote(fw({ customer: 'Noor / Ahmed' })), null);
});
test('16 farewell deleted flag punctuated dropped', () => {
  assert.equal(F.normalizeFarewellNote(fw({ deleted: 'yes!' })), null);
});
test('17 farewell removed/trashed status dropped', () => {
  assert.equal(F.normalizeFarewellNote(fw({ status: 'removed.' })), null);
  assert.equal(F.normalizeFarewellNote(fw({ status: 'trashed' })), null);
});
test('18 farewell returnInvited no variants honoured', () => {
  assert.equal(F.normalizeFarewellNote(fw({ returnInvited: '0.0' })).returnInvited, false);
  assert.equal(F.normalizeFarewellNote(fw({ returnInvited: 'do not invite' })).returnInvited, false);
});
test('19 farewell datetime date part kept, validator strict', () => {
  assert.equal(F.normalizeFarewellNote(fw({ date: '2026-11-08T10:00:00' })).date, '2026-11-08');
  assert.equal(F.validFarewellNoteDate('2026/11/08'), false);
});
test('20 farewell zero customer refused', () => {
  assert.equal(F.normalizeFarewellNote(fw({ customer: '0' })), null);
});
