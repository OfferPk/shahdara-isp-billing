import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStrictLastInteractionDate,
  latestMessageDateForCustomer,
  latestVisitDateForCustomer,
  lastInteractionFor,
  lastInteractionLineHtml,
} from '../last-interaction-line.js';
import {
  validNoShowNoteDate,
  normalizeNoShowNote,
  normalizeNoShowNoteList,
  findNoShowNote,
  recordNoShowNote,
  removeNoShowNote,
  noShowNotesInPeriod,
  noShowNoteCustomers,
  noShowNoteSummaryText,
  noShowNoteCsv,
} from '../no-show-note.js';
import {
  normalizeRecheck,
  normalizeRecheckList,
  ticketRechecks,
  recheckTickets,
  failedFollowUp,
  recheckCsv,
} from '../recheck.js';

// Pattern-fake fixtures only — never a real customer.

test('last-interaction: Urdu/Arabic digit dates fold to canonical', () => {
  assert.equal(isStrictLastInteractionDate('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(latestVisitDateForCustomer([{ customerId: 'C-1', date: '۲۰۲۶-۱۱-۰۵' }], 'C-1'), '2026-11-05');
  assert.equal(lastInteractionFor({ paymentDate: '٢٠٢٦-١١-٠٦' }).date, '2026-11-06');
});

test('last-interaction: year 0000 is not a real date', () => {
  assert.equal(isStrictLastInteractionDate('0000-01-01'), false);
  assert.equal(lastInteractionFor({ visitDate: '0000-12-31' }), null);
});

test('last-interaction: placeholder customer id matches nobody', () => {
  assert.equal(latestVisitDateForCustomer([{ customerId: '-', date: '2026-11-05' }], '-'), null);
  assert.equal(latestMessageDateForCustomer([{ customerId: 'n/a', sentDate: '2026-11-05' }], 'N/A'), null);
  assert.equal(latestVisitDateForCustomer([{ customerId: 'unknown', date: '2026-11-05' }], 'unknown'), null);
});

test('last-interaction: unsent message rows do not count as sent', () => {
  assert.equal(latestMessageDateForCustomer([
    { customerId: 'C-1', sent: true, sentDate: '2026-11-01' },
    { customerId: 'C-1', sent: false, sentDate: '2026-11-09' },
    { customerId: 'C-1', sent: 'false', sentDate: '2026-11-08' },
  ], 'C-1'), '2026-11-01');
});

test('last-interaction: html type folds case, unknown type is none', () => {
  assert.ok(lastInteractionLineHtml({ type: ' Payment ', date: '2026-11-06' }, {}).includes('Last payment'));
  assert.ok(lastInteractionLineHtml({ type: 'constructor', date: '2026-11-06' }, {}).includes('No interaction recorded'));
  assert.ok(!lastInteractionLineHtml({ type: 'garbage', date: '2026-11-06' }, {}).includes('Last message'));
});

test('last-interaction: damaged labels fall back to defaults', () => {
  const html = lastInteractionLineHtml({ type: 'visit', date: '2026-11-03' }, { heading: null, visit: 42, none: '-' });
  assert.ok(html.includes('Last interaction'));
  assert.ok(html.includes('Last visit'));
  assert.ok(!html.includes('42'));
  assert.ok(lastInteractionLineHtml(null, { heading: '  ', none: { x: 1 } }).includes('No interaction recorded'));
});

test('last-interaction: numeric customer id matches its string spelling', () => {
  assert.equal(latestVisitDateForCustomer([{ customerId: 101, date: '2026-11-05' }], '101'), '2026-11-05');
  assert.equal(latestMessageDateForCustomer([{ customerId: '101', sentDate: '2026-11-04' }], 101), '2026-11-04');
});

test('no-show: Urdu-digit date and period bounds fold', () => {
  assert.equal(normalizeNoShowNote({ id: 'NS-1', appointmentId: 'A-1', date: '۲۰۲۶-۱۱-۰۸' }).date, '2026-11-08');
  assert.equal(noShowNotesInPeriod(
    [{ id: 'NS-1', appointmentId: 'A-1', date: '2026-11-08' }], '۲۰۲۶-۱۱-۰۱', '۲۰۲۶-۱۱-۳۰',
  ).length, 1);
});

test('no-show: year 0000 refused', () => {
  assert.equal(validNoShowNoteDate('0000-01-01'), false);
  assert.equal(normalizeNoShowNote({ id: 'NS-1', appointmentId: 'A-1', date: '0000-11-08' }), null);
});

test('no-show: placeholder id or appointment refused', () => {
  assert.equal(normalizeNoShowNote({ id: '-', appointmentId: 'A-1', date: '2026-11-08' }), null);
  assert.equal(normalizeNoShowNote({ id: 'NS-1', appointmentId: 'n/a', date: '2026-11-08' }), null);
  assert.equal(normalizeNoShowNote({ id: 'unknown', appointmentId: 'A-1', date: '2026-11-08' }), null);
});

test('no-show: one note per missed appointment', () => {
  assert.equal(normalizeNoShowNoteList([
    { id: 'NS-1', appointmentId: 'APT-1', date: '2026-11-08', reason: 'first' },
    { id: 'NS-2', appointmentId: 'apt-1', date: '2026-11-09', reason: 'second' },
  ]).length, 1);
  assert.equal(recordNoShowNote(
    [{ id: 'NS-1', appointmentId: 'APT-1', date: '2026-11-08' }],
    { id: 'NS-2', appointmentId: 'APT-1', date: '2026-11-09' },
  ).length, 1);
});

test('no-show: placeholder customer, reason and next step fold empty', () => {
  const note = normalizeNoShowNote({
    id: 'NS-1', appointmentId: 'A-1', customer: '-', date: '2026-11-08', reason: 'n/a', nextStep: 'not set',
  });
  assert.equal(note.customer, '');
  assert.equal(note.reason, '');
  assert.equal(note.nextStep, '');
  assert.ok(noShowNoteSummaryText([{ id: 'NS-1', appointmentId: 'A-1', date: '2026-11-08', reason: '-' }])
    .includes('0 with a reason'));
  assert.equal(noShowNoteCustomers([
    { id: 'NS-1', appointmentId: 'A-1', customer: 'unknown', date: '2026-11-08' },
  ]).length, 0);
});

test('no-show: CSV formula cells are guarded inside the quotes', () => {
  const csv = noShowNoteCsv([{
    id: 'NS-1', appointmentId: 'A-1', customer: '=2+2', date: '2026-11-08',
    reason: '+SUM(A1:A2)', nextStep: '@cmd',
  }]);
  assert.ok(csv.includes('"\'=2+2"'));
  assert.ok(csv.includes('"\'+SUM'));
  assert.ok(csv.includes('"\'@cmd"'));
});

test('no-show: id case variants are one record', () => {
  assert.equal(normalizeNoShowNoteList([
    { id: 'NS-1', appointmentId: 'A-1', date: '2026-11-08' },
    { id: 'ns-1', appointmentId: 'A-2', date: '2026-11-09' },
  ]).length, 1);
  assert.equal(findNoShowNote([{ id: 'NS-1', appointmentId: 'A-1', date: '2026-11-08' }], 'ns-1').id, 'NS-1');
  assert.equal(removeNoShowNote([{ id: 'NS-1', appointmentId: 'A-1', date: '2026-11-08' }], 'ns-1').length, 0);
});

test('recheck: Urdu-digit date folds', () => {
  assert.equal(normalizeRecheck({
    id: 'R-1', ticketId: 'T-1', recheckDate: '۲۰۲۶-۱۱-۰۴', result: 'holding',
  }).recheckDate, '2026-11-04');
});

test('recheck: year 0000 refused', () => {
  assert.equal(normalizeRecheck({
    id: 'R-1', ticketId: 'T-1', recheckDate: '0000-11-04', result: 'holding',
  }), null);
});

test('recheck: placeholder id or ticket refused', () => {
  assert.equal(normalizeRecheck({
    id: '-', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed',
  }), null);
  assert.equal(normalizeRecheck({
    id: 'R-1', ticketId: 'n/a', recheckDate: '2026-11-04', result: 'failed',
  }), null);
});

test('recheck: duplicate id counted once', () => {
  assert.equal(normalizeRecheckList([
    { id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed' },
    { id: 'r-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed' },
  ]).length, 1);
  assert.equal(failedFollowUp([
    { id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed' },
    { id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed' },
  ])[0].failedCount, 1);
});

test('recheck: ticket case variants are one ticket', () => {
  assert.equal(recheckTickets([
    { id: 'R-1', ticketId: 'T-100', recheckDate: '2026-11-04', result: 'failed' },
    { id: 'R-2', ticketId: 't-100', recheckDate: '2026-11-05', result: 'failed' },
  ]).length, 1);
  assert.equal(ticketRechecks([
    { id: 'R-1', ticketId: 'T-100', recheckDate: '2026-11-04', result: 'holding' },
  ], 't-100').length, 1);
  assert.equal(failedFollowUp([
    { id: 'R-1', ticketId: 'T-100', recheckDate: '2026-11-04', result: 'failed' },
    { id: 'R-2', ticketId: 't-100', recheckDate: '2026-11-05', result: 'failed' },
  ]).length, 1);
});

test('recheck: placeholder note folds empty and CSV is formula-safe', () => {
  assert.equal(normalizeRecheck({
    id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'holding', note: 'n/a',
  }).note, '');
  const csv = recheckCsv([{
    id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed', note: '=2+2',
  }]);
  assert.ok(csv.includes("'=2+2"));
  const crCsv = recheckCsv([{
    id: 'R-1', ticketId: 'T-1', recheckDate: '2026-11-04', result: 'failed', note: 'a\rb',
  }]);
  assert.equal(crCsv.split('\n').length, 2);
});
