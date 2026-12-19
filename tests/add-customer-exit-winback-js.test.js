/**
 * add-customer-exit-winback-js.test.js — Add Customer exit/winback JS
 * batch (19 fixes): placeholder-as-empty, bidi/ZW cleaning, Urdu/Arabic
 * digit folding, spelling-variant canonicalisation, prototype-safe
 * mohalla lookup, duplicate guards, forged-view safety and CSV formula
 * guards across exit-reasons.js (plan57), winback-queue.js (plan59)
 * and winback-outcome.js (plan264). Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../exit-reasons.js';
import * as Q from '../winback-queue.js';
import * as O from '../winback-outcome.js';

const ex = { customerId: 'c-1', customerName: 'Ali Raza', mohalla: 'Bani', reason: 'price', recordedDate: '2026-10-05', note: 'too costly' };
const wo = { id: 'WO-1', customer: 'Ahmed Raza', attemptDate: '2026-11-08', outcome: 'no answer', note: 'Called twice.' };

test('1 exit placeholder id refused; placeholder name/mohalla/note blank', () => {
  assert.equal(E.normalizeExitRecord({ ...ex, customerId: 'N/A' }), null);
  assert.equal(E.normalizeExitRecord({ ...ex, customerId: 'not set' }), null);
  const clean = E.normalizeExitRecord({ ...ex, customerName: 'unknown', mohalla: 'not recorded', note: '-' });
  assert.equal(clean.customerName, '');
  assert.equal(clean.mohalla, '');
  assert.equal(clean.note, '');
});

test('2 exit bidi/ZW/whitespace cleaned, duplicate id variant one record', () => {
  assert.equal(E.normalizeExitRecord({ ...ex, customerName: 'Ali\u202E  Raza\u200b' }).customerName, 'Ali Raza');
  assert.equal(E.normalizeExitRecordList([ex, { ...ex, customerId: 'c\u200b-1', reason: 'other' }]).length, 1);
  assert.equal(E.findExitRecord([ex], ' c-1\u200b ').customerId, 'c-1');
});

test('3 exit Urdu/Arabic digit date and month folded', () => {
  assert.equal(E.validExitDate('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(E.validExitMonth('٢٠٢٦-١٠'), '2026-10');
  assert.equal(E.normalizeExitRecord({ ...ex, recordedDate: '۲۰۲۶-۱۰-۰۵' }).recordedDate, '2026-10-05');
  assert.equal(E.exitFilename('۲۰۲۶-۱۰'), 'exit-reasons-2026-10.csv');
});

test('4 exit reason spelling variants canonical; non-string date forge refused', () => {
  assert.equal(E.normalizeExitRecord({ ...ex, reason: 'Repeated Faults' }).reason, 'repeated_faults');
  assert.equal(E.normalizeExitRecord({ ...ex, reason: 'PRICE' }).reason, 'price');
  assert.equal(E.normalizeExitRecord({ ...ex, recordedDate: 20261005 }), null);
  assert.equal(E.normalizeExitRecord({ ...ex, recordedDate: true }), null);
});

test('5 exit mohalla prototype-safe; departed duplicates/placeholders deduped', () => {
  assert.equal(E.canonicalExitMohalla('constructor').label, 'constructor');
  assert.equal(typeof E.canonicalExitMohalla('__proto__').key, 'string');
  assert.equal(E.canonicalExitMohalla('not set').label, 'Unassigned');
  const view = E.buildMonthlyExitView([], [
    { id: 'c-9', name: 'Sana', mohalla: 'not set', area: 'Kishti' },
    { id: 'c-9', name: 'Sana', mohalla: 'Bani' },
    { id: 'N/A', name: 'Ghost', mohalla: 'Bani' },
  ], '2026-10');
  assert.equal(view.noReason.total, 1);
  assert.equal(view.noReason.customers[0].mohalla, 'KISHTII');
});

test('6 exit CSV formula guard and CR cleaning', () => {
  const view = E.buildMonthlyExitView([{ ...ex, customerName: '=cmd', mohalla: '@x\ry' }], [], '2026-10');
  assert.ok(E.exitCsv(view).includes("'=cmd"));
  assert.ok(E.exitCsv(view).includes("'@x y"));
});

test('7 exit forged view never crashes or prints undefined/NaN', () => {
  const out = E.exitSummaryText({ month: '2026-10', totals: { total: 'x' }, byReason: [null, { name: 'Price', count: NaN }], noReason: { total: -2 } })
    + E.exitHtml({ month: '2026-10', totals: {}, byReason: [null], byMohalla: [null], monthRecords: [null], noReason: { total: 1, customers: [null] } })
    + E.exitCsv({ byReason: [null], byMohalla: [null], monthRecords: [null], noReason: { customers: [null] } });
  assert.ok(!out.includes('undefined'));
  assert.ok(!out.includes('NaN'));
});

test('8 queue placeholder id dropped, fallbacks honoured, duplicates merged, numeric id canonical', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [
      { id: 'N/A', name: 'Ghost' },
      { id: 'c1', name: 'not set', customerName: 'Ali Raza', mohalla: 'unknown', area: 'Bani', archivedAt: '2026-08-01' },
      { id: 'c1', name: 'Ali Raza', archivedAt: '2026-08-01' },
      { id: 7, name: 'Sana', archivedAt: '2026-09-01' },
    ],
    today: '2026-11-04',
  });
  assert.equal(queue.length, 2);
  assert.equal(queue.find((e) => e.customerId === 'c1').customerName, 'Ali Raza');
  assert.equal(queue.find((e) => e.customerId === 'c1').mohalla, 'Bani');
  assert.ok(queue.some((e) => e.customerId === '7'));
});

test('9 queue bidi cleaning and do-not-recontact variant matching', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [{ id: 'c1', name: 'Ali\u202E  Raza\u200b', mohalla: 'Ba\u200bni', archivedAt: '2026-08-01' }],
    doNotRecontactIds: ['c\u200b1'],
    today: '2026-11-04',
  });
  assert.equal(queue.length, 0);
  assert.deepEqual(Q.markDoNotRecontact([], 'N/A'), []);
  assert.equal(Q.markDoNotRecontact(['c1'], 'c\u200b1').length, 1);
});

test('10 queue Urdu digit dates folded; datetime garbage refused', () => {
  assert.equal(Q.validWinbackDate('۲۰۲۶-۱۱-۰۴'), '2026-11-04');
  assert.equal(Q.winbackDatePart('۲۰۲۶-۰۸-۰۱T۱۰:۰۰'), '2026-08-01');
  assert.equal(Q.winbackDatePart('2026-08-01garbage'), null);
  assert.equal(Q.winbackDatePart('2026-08-01T99:99'), null);
  assert.equal(Q.daysSinceLeaving('۲۰۲۶-۱۱-۰۴', '2026-11-04'), 0);
});

test('11 queue exit/save spelling variants and numeric ids match', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [{ id: 7, name: 'Ali', archivedAt: '2026-08-01' }],
    exitRecords: [{ customerId: '7', reason: 'Repeated Faults', recordedDate: '2026-08-01' }],
    saveConversations: [{ customerId: 7, outcome: 'Still-Deciding', conversationDate: '2026-07-28' }],
    today: '2026-11-04',
  });
  assert.equal(queue[0].exitReason, 'repeated_faults');
  assert.equal(queue[0].saveOutcome, 'still_deciding');
});

test('12 draft placeholder name/change omitted, variant case honoured', () => {
  const draft = Q.buildRecontactDraft({ customerId: 'c1', customerName: 'not set' }, { whatChanged: 'N/A', variant: 'URDU' });
  assert.equal(draft.variant, 'urdu');
  assert.ok(!draft.text.includes('not set'));
  assert.ok(!draft.text.includes('N/A'));
  assert.equal(Q.buildRecontactDraft({ customerId: 'N/A', customerName: 'Ali' }, {}), null);
});

test('13 send log forge cleaned and exact duplicate not double-appended', () => {
  let log = Q.logWinbackSend([], { customerId: 'c1', sentAt: 'garbage', variant: 'URDU', channel: 'not set' });
  log = Q.logWinbackSend(log, { customerId: 'c1', sentAt: 'garbage', variant: 'URDU', channel: 'not set' });
  assert.equal(log.length, 1);
  assert.equal(log[0].sentAt, '');
  assert.equal(log[0].variant, 'urdu');
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(Q.logWinbackSend([], { customerId: 'N/A', sentAt: '2026-11-04T10:00' }).length, 0);
});

test('14 queue forged summary/html/csv safe and CSV formula guarded', () => {
  assert.equal(Q.buildWinbackSummary([null, { customerId: 'c1', exitReason: 'price' }]).total, 1);
  const html = Q.winbackHtml([null, { customerId: 'c1', customerName: 'Ali', mohalla: 'Bani', leftDate: null, daysSinceLeaving: null, exitReasonLabel: 'Not recorded', saveOutcomeLabel: 'Not recorded' }]);
  assert.ok(!html.includes('undefined'));
  const csv = Q.winbackCsv([null, { customerId: 'c1', customerName: '=cmd', mohalla: '@x', leftDate: null, daysSinceLeaving: null, exitReason: null, saveOutcome: null }]);
  assert.ok(csv.includes("'=cmd"));
});

test('15 outcome placeholder refused, numeric id canonical, placeholder followup dropped', () => {
  assert.equal(O.recordWinbackOutcome([], { ...wo, id: 'N/A' }).length, 0);
  assert.equal(O.recordWinbackOutcome([], { ...wo, customer: 'unknown' }).length, 0);
  assert.equal(O.recordWinbackOutcome([], { ...wo, note: 'not set' }).length, 0);
  assert.equal(O.recordWinbackOutcome([], { ...wo, id: 7 })[0].id, '7');
  assert.equal(O.recordWinbackOutcome([], { ...wo, followups: [{ date: '2026-11-09', note: '-' }] })[0].followups.length, 0);
});

test('16 outcome bidi cleaning and identity variant matching', () => {
  const list = O.recordWinbackOutcome([], { ...wo, customer: 'Ahmed\u202E  Raza\u200b', note: 'Called\u200b twice.\nNo reply.' });
  assert.equal(list[0].customer, 'Ahmed Raza');
  assert.equal(list[0].note, 'Called twice. No reply.');
  assert.equal(O.attemptsForCustomer(list, 'ahmed\u200b  raza').length, 1);
  assert.equal(O.openWinbackCustomers([{ ...wo, outcome: 'returned' }], ['Ahmed\u200b Raza']).length, 0);
});

test('17 outcome Urdu digit dates folded canonical, year 0000 refused', () => {
  assert.equal(O.validWinbackOutcomeDate('۲۰۲۶-۱۱-۰۸'), true);
  assert.equal(O.recordWinbackOutcome([], { ...wo, attemptDate: '۲۰۲۶-۱۱-۰۸' })[0].attemptDate, '2026-11-08');
  assert.equal(O.validWinbackOutcomeDate('0000-01-01'), false);
  assert.equal(O.addWinbackOutcomeNote([wo], 'WO-1', '۲۰۲۶-۱۱-۱۱', 'Tried again.')[0].followups[0].date, '2026-11-11');
});

test('18 outcome spelling variants; followup duplicate/before-attempt dropped', () => {
  assert.equal(O.recordWinbackOutcome([], { ...wo, outcome: 'no-answer' })[0].outcome, 'no answer');
  assert.equal(O.recordWinbackOutcome([], { ...wo, outcome: 'no  answer' })[0].outcome, 'no answer');
  const entry = O.recordWinbackOutcome([], {
    ...wo,
    followups: [
      { date: '2026-11-09', note: 'Again.' },
      { date: '2026-11-09', note: 'Again.' },
      { date: '2026-11-01', note: 'Before.' },
    ],
  })[0];
  assert.equal(entry.followups.length, 1);
});

test('19 outcome duplicate attempt one record and CSV formula guarded', () => {
  assert.equal(O.normalizeWinbackOutcomeList([wo, { ...wo, id: 'WO-2', note: 'Again.' }]).length, 1);
  assert.ok(O.winbackOutcomeCsv([{ ...wo, customer: '=cmd', note: '@x' }]).includes('"\'=cmd"'));
});
