/**
 * customers-winback-exit-reasons-js.test.js — Customers winback/exit
 * JS batch pins (26 fixes, probe-first: 0/26 on original).
 * Pattern-fake data only; no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as q from '../winback-queue.js';
import * as e from '../exit-reasons.js';
import * as c from '../winback-cadence.js';
import * as o from '../winback-outcome.js';

test('Q1 urdu-digit dates fold in winback queue', () => {
  assert.equal(q.validWinbackDate('۲۰۲۶-۱۱-۰۴'), '2026-11-04');
  assert.equal(q.daysSinceLeaving('٢٠٢٦-١١-٠١', '2026-11-04'), 3);
});

test('Q2 exit reason and save outcome case/separator normalize', () => {
  const r = q.buildWinbackQueue({
    formerCustomers: [{ id: 'a', archivedAt: '2026-10-01' }],
    exitRecords: [{ customerId: 'a', reason: 'Repeated Faults', recordedDate: '2026-10-01' }],
    saveConversations: [{ customerId: 'a', outcome: 'DECLINED-LEFT', conversationDate: '2026-09-01' }],
    today: '2026-11-04',
  });
  assert.equal(r[0].exitReason, 'repeated_faults');
  assert.equal(r[0].saveOutcome, 'declined_left');
});

test('Q3 placeholder name/mohalla fall back; draft placeholder omitted', () => {
  const r = q.buildWinbackQueue({
    formerCustomers: [{ id: 'a', name: '—', customerName: 'Fake One', mohalla: 'N/A', area: 'Area A', archivedAt: '2026-10-01' }],
    today: '2026-11-04',
  });
  assert.equal(r[0].customerName, 'Fake One');
  assert.equal(r[0].mohalla, 'Area A');
  const d = q.buildRecontactDraft({ customerId: 'a', customerName: '—' }, { whatChanged: 'n/a' });
  assert.match(d.text, /Alaikum customer,/);
  assert.doesNotMatch(d.text, /n\/a/i);
});

test('Q4 duplicate former customer deduped; latest exit record wins', () => {
  const r = q.buildWinbackQueue({
    formerCustomers: [
      { id: 'a', name: 'Fake One', archivedAt: '2026-10-01' },
      { id: 'a', name: 'Fake Dup', archivedAt: '2026-09-01' },
    ],
    exitRecords: [
      { customerId: 'a', reason: 'price', recordedDate: '2026-10-01' },
      { customerId: 'a', reason: 'competitor', recordedDate: '2026-09-01' },
    ],
    today: '2026-11-04',
  });
  assert.equal(r.length, 1);
  assert.equal(r[0].exitReason, 'price');
});

test('Q5 datePart refuses garbage suffix and invalid time', () => {
  assert.equal(q.winbackDatePart('2026-08-01XYZ'), null);
  assert.equal(q.winbackDatePart('2026-08-01T99:99'), null);
  assert.equal(q.winbackDatePart('2026-08-01T10:00'), '2026-08-01');
});

test('Q6 winback CSV defuses spreadsheet-formula cells', () => {
  const csv = q.winbackCsv([{ customerId: 'a', customerName: '=HYPERLINK("x")', mohalla: '+cmd', leftDate: null, daysSinceLeaving: null, exitReason: null, saveOutcome: null }]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("'+cmd"));
});

test('Q7 damaged queue summary/html/csv never throw', () => {
  assert.equal(q.buildWinbackSummary([null, { exitReason: 'price' }, 'x']).total, 1);
  assert.match(q.winbackSummaryText({}), /0 former/);
  assert.equal(typeof q.winbackHtml([null]), 'string');
  assert.equal(typeof q.winbackCsv([null]), 'string');
});

test('E1 urdu-digit exit date and month fold', () => {
  assert.equal(e.validExitDate('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(e.validExitMonth('٢٠٢٦-١٠'), '2026-10');
});

test('E2 exit reason case/separator normalize', () => {
  assert.equal(e.normalizeExitRecord({ customerId: 'a', reason: 'Service Quality' }).reason, 'service_quality');
});

test('E3 canonical mohalla is prototype-safe', () => {
  assert.deepEqual(e.canonicalExitMohalla('constructor'), { key: 'constructor', label: 'constructor' });
  assert.equal(typeof e.canonicalExitMohalla('__proto__').label, 'string');
});

test('E4 placeholder mohalla/name/note empty; area fallback works', () => {
  const r = e.normalizeExitRecord({ customerId: 'a', customerName: 'N/A', mohalla: '—', reason: 'price', note: 'not recorded' });
  assert.equal(r.customerName, '');
  assert.equal(r.mohalla, '');
  assert.equal(r.note, '');
  assert.equal(e.canonicalExitMohalla('—').key, '__unassigned__');
  const v = e.buildMonthlyExitView([], [{ id: 'b', name: '—', mohalla: '—', area: 'Bani' }], '2026-10');
  assert.equal(v.noReason.customers[0].mohalla, 'BANII');
  assert.equal(v.noReason.customers[0].customerName, '');
});

test('E5 no-reason list dedupes duplicate departed ids', () => {
  assert.equal(e.buildMonthlyExitView([], [{ id: 'b', name: 'Fake' }, { id: 'b', name: 'Fake' }], '2026-10').noReason.total, 1);
});

test('E6 exit CSV defuses spreadsheet-formula cells', () => {
  const csv = e.exitCsv(e.buildMonthlyExitView(
    [{ customerId: 'a', customerName: '=cmd', mohalla: 'Bani', reason: 'price', recordedDate: '2026-10-01' }], [], '2026-10'));
  assert.ok(csv.includes("'=cmd"));
});

test('E7 damaged exit view html/csv/summary never throw or leak functions', () => {
  const v = {
    month: '2026-10', totals: { total: 'x' },
    byReason: [null, { name: 'Price', count: 1 }], byMohalla: [null],
    monthRecords: [null, { customerId: 'a', reason: 'constructor', recordedDate: '2026-10-01' }],
    noReason: { total: 0, customers: [] }, undatedRecords: 0,
  };
  assert.equal(typeof e.exitHtml(v), 'string');
  assert.ok(!e.exitHtml(v).includes('function'));
  assert.equal(typeof e.exitCsv(v), 'string');
  assert.match(e.exitSummaryText(v), /0 exit/);
});

test('C1 urdu-digit cadence date, step and gap fold', () => {
  const r = c.normalizeWinbackCadence({ id: 'W1', customerId: 'Fake A', startDate: '۲۰۲۶-۱۱-۰۱', step: '۲', lastStepDate: '2026-11-02' });
  assert.equal(r.startDate, '2026-11-01');
  assert.equal(r.step, 2);
  assert.equal(c.normalizeCadenceSettings({ firstGapDays: '۳', secondGapDays: '۱۴' }).firstGapDays, 3);
});

test('C2 cadence status case/separator normalize (do-not-contact safety)', () => {
  assert.equal(c.normalizeWinbackCadence({ id: 'W1', customerId: 'Fake A', startDate: '2026-11-01', status: 'Do Not Contact' }).status, 'do-not-contact');
  assert.equal(c.normalizeWinbackCadence({ id: 'W1', customerId: 'Fake A', startDate: '2026-11-01', status: 'RETURNED' }).status, 'returned');
});

test('C3 boolean and huge cadence gaps are bounded', () => {
  const s = c.normalizeCadenceSettings({ firstGapDays: true, secondGapDays: 999999 });
  assert.equal(s.firstGapDays, 7);
  assert.ok(s.secondGapDays <= 3650);
});

test('C4 cadence list dedupes duplicate id and customer', () => {
  assert.equal(c.normalizeWinbackCadenceList([
    { id: 'W1', customerId: 'Fake A', startDate: '2026-11-01' },
    { id: 'W1', customerId: 'Fake B', startDate: '2026-11-01' },
    { id: 'W2', customerId: 'fake a', startDate: '2026-11-01' },
  ]).length, 1);
});

test('C5 last-step before start dropped; early completion refused', () => {
  const r = c.normalizeWinbackCadence({ id: 'W1', customerId: 'Fake A', startDate: '2026-11-10', step: 2, lastStepDate: '2026-11-01' });
  assert.equal(r.lastStepDate, '');
  const list = c.startWinbackCadence([], { id: 'W1', customerId: 'Fake A', startDate: '2026-11-10' });
  assert.equal(c.completeWinbackStep(list, 'W1', '2026-11-01')[0].step, 1);
});

test('C6 cadence CSV formula guard and string step label', () => {
  assert.ok(c.winbackCadenceCsv([{ id: 'W1', customerId: '=cmd', startDate: '2026-11-01' }], null).includes("'=cmd"));
  assert.equal(c.winbackCadenceStepLabel('2'), 'Second follow-up');
  assert.equal(c.winbackCadenceStepLabel('۲'), 'Second follow-up');
});

test('O1 urdu-digit outcome dates stored folded', () => {
  const r = o.recordWinbackOutcome([], { id: 'O1', customer: 'Fake A', attemptDate: '۲۰۲۶-۱۱-۰۸', outcome: 'returned', note: 'Back.' });
  assert.equal(r[0].attemptDate, '2026-11-08');
  assert.equal(o.validWinbackOutcomeDate('۲۰۲۶-۱۱-۰۸'), true);
});

test('O2 outcome separator variants normalize', () => {
  assert.equal(o.recordWinbackOutcome([], { id: 'O1', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'no-answer', note: 'Called.' })[0].outcome, 'no answer');
  assert.equal(o.recordWinbackOutcome([], { id: 'O2', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'NO_ANSWER', note: 'Called.' })[0].outcome, 'no answer');
});

test('O3 placeholder outcome id/customer/note refused; open list drops placeholders', () => {
  assert.equal(o.recordWinbackOutcome([], { id: '—', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'returned', note: 'Back.' }).length, 0);
  assert.equal(o.recordWinbackOutcome([], { id: 'O1', customer: 'N/A', attemptDate: '2026-11-08', outcome: 'returned', note: 'Back.' }).length, 0);
  assert.equal(o.recordWinbackOutcome([], { id: 'O1', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'returned', note: '—' }).length, 0);
  assert.deepEqual(o.openWinbackCustomers([], ['—', 'Fake A']), ['Fake A']);
});

test('O4 outcome CSV defuses spreadsheet-formula cells', () => {
  assert.ok(o.winbackOutcomeCsv([{ id: 'O1', customer: '=cmd', attemptDate: '2026-11-08', outcome: 'returned', note: 'Back.' }]).includes("'=cmd"));
});

test('O5 follow-up deduped and before-attempt follow-up refused', () => {
  let list = o.recordWinbackOutcome([], { id: 'O1', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'declined', note: 'No.' });
  list = o.addWinbackOutcomeNote(list, 'O1', '2026-11-09', 'Again.');
  list = o.addWinbackOutcomeNote(list, 'O1', '2026-11-09', 'Again.');
  list = o.addWinbackOutcomeNote(list, 'O1', '2026-11-01', 'Too early.');
  assert.equal(list[0].followups.length, 1);
});

test('O6 whitespace-collapse match; same-date latest is last recorded', () => {
  const list = [
    { id: 'O2', customer: 'Fake  A', attemptDate: '2026-11-08', outcome: 'declined', note: 'First recorded.' },
    { id: 'O1', customer: 'Fake A', attemptDate: '2026-11-08', outcome: 'returned', note: 'Second recorded.' },
  ];
  assert.equal(o.attemptsForCustomer(list, 'Fake A').length, 2);
  assert.equal(o.latestWinbackOutcome(list, 'Fake A').id, 'O1');
});
