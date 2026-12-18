import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../absence-cover.js';
import * as H from '../absence-handover-checklist.js';

const A = { id: 'AC-1', coverPerson: 'Saad Ahmed', fromDate: '2026-11-02', toDate: '2026-11-06', scope: 'Shop decisions', handoverNoteRef: 'HN-1' };
const F = { id: 'AHC-1', coverFrom: '2026-11-07', coverTo: '2026-11-09', coveringPerson: 'Saad Ahmed', steps: [{ label: 'Open shop', done: true }, { label: 'Lock shop', done: false }] };

test('1 cover numeric id preserved (0 real, boolean refused), find/remove numeric', () => {
  assert.equal(C.normalizeCoverPeriod({ ...A, id: 7 }).id, '7');
  assert.equal(C.normalizeCoverPeriod({ ...A, id: 0 }).id, '0');
  assert.equal(C.normalizeCoverPeriod({ ...A, id: true }), null);
  assert.equal(C.findCoverPeriod([{ ...A, id: 7 }], 7).id, '7');
  assert.deepEqual(C.removeCoverPeriod([{ ...A, id: 7 }], 7), []);
});

test('2 cover Urdu-digit dates read as ASCII (valid, stored, for-date, gaps)', () => {
  assert.equal(C.validCoverDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(C.validCoverDate('٢٠٢٦-١١-٠٢'), true);
  assert.equal(C.normalizeCoverPeriod({ ...A, fromDate: '۲۰۲۶-۱۱-۰۲', toDate: '۲۰۲۶-۱۱-۰۶' }).fromDate, '2026-11-02');
  assert.equal(C.coverPeriodsForDate([A], '۲۰۲۶-۱۱-۰۳').length, 1);
  assert.deepEqual(C.coverGaps([A], '۲۰۲۶-۱۱-۰۱', '۲۰۲۶-۱۱-۰۷'), [
    { fromDate: '2026-11-01', toDate: '2026-11-01' },
    { fromDate: '2026-11-07', toDate: '2026-11-07' },
  ]);
});

test('3 cover person identity folds case/spacing in summary and filter', () => {
  const list = [A, { ...A, id: 'AC-2', coverPerson: 'saad  ahmed', fromDate: '2026-11-10', toDate: '2026-11-11' }];
  assert.match(C.coverSummaryText(list), /across 1 person/);
  assert.equal(C.coverPeriodsForPerson([{ ...A, coverPerson: 'Saad  Ahmed' }], 'saad ahmed').length, 1);
});

test('4 cover CSV formula neutralised, no raw CR survives', () => {
  const csv = C.coverCsv([{ ...A, scope: '=2+2', coverPerson: '@Saad', handoverNoteRef: 'x\ry' }]);
  assert.match(csv, /'@Saad/);
  assert.match(csv, /'=2\+2/);
  assert.equal(csv.includes('\r'), false);
});

test('5 cover HTML escapes single quote', () => {
  assert.match(C.coverPeriodHtml({ ...A, scope: "it's" }), /it&#39;s/);
});

test('6 cover text newline/bidi cannot forge lines', () => {
  const text = C.coverPeriodText({ ...A, scope: 'ok\nForged line', coverPerson: 'Saad\u202e Ahmed' });
  assert.equal(text.includes('\n'), false);
  assert.equal(text.includes('\u202e'), false);
  assert.match(text, /ok Forged line/);
});

test('7 archived/cancelled cover period covers nothing (gaps stay visible)', () => {
  assert.deepEqual(C.normalizeCoverList([{ ...A, status: 'archived' }]), []);
  assert.deepEqual(C.normalizeCoverList([{ ...A, archived: true }]), []);
  assert.deepEqual(C.coverGaps([{ ...A, status: 'cancelled' }], '2026-11-02', '2026-11-06'),
    [{ fromDate: '2026-11-02', toDate: '2026-11-06' }]);
});

test('8 cover duplicate id case-variant refused; find/remove fold case', () => {
  assert.equal(C.normalizeCoverList([A, { ...A, id: 'ac-1', coverPerson: 'Other' }]).length, 1);
  assert.equal(C.recordCoverPeriod([A], { ...A, id: 'AC-1'.toLowerCase() }).length, 1);
  assert.equal(C.findCoverPeriod([A], 'ac-1').id, 'AC-1');
  assert.deepEqual(C.removeCoverPeriod([A], 'ac-1'), []);
});

test('9 cover Urdu digits in scope/handover phone ref read as ASCII', () => {
  const clean = C.normalizeCoverPeriod({ ...A, scope: 'Call ۰۳۰۰', handoverNoteRef: '۰۳۰۰-۱۲۳۴۵۶۷' });
  assert.equal(clean.scope, 'Call 0300');
  assert.equal(clean.handoverNoteRef, '0300-1234567');
});

test('10 cover array-shaped raw record refused', () => {
  const arr = [];
  arr.id = 'AC-9'; arr.coverPerson = 'Saad'; arr.fromDate = '2026-11-02'; arr.toDate = '2026-11-03';
  assert.equal(C.normalizeCoverPeriod(arr), null);
});

test('11 checklist numeric id preserved (0 real, boolean refused), find/remove/set numeric', () => {
  assert.equal(H.normalizeAbsenceHandoverChecklist({ ...F, id: 0 }).id, '0');
  assert.equal(H.normalizeAbsenceHandoverChecklist({ ...F, id: true }), null);
  assert.equal(H.findAbsenceHandoverChecklist([{ ...F, id: 5 }], 5).id, '5');
  assert.deepEqual(H.removeAbsenceHandoverChecklist([{ ...F, id: 5 }], 5), []);
  assert.equal(H.setAbsenceHandoverChecklistStepDone([{ ...F, id: 5 }], 5, 1, true)[0].steps[1].done, true);
});

test('12 checklist Urdu-digit cover dates read as ASCII', () => {
  assert.equal(H.validAbsenceHandoverChecklistDay('۲۰۲۶-۱۱-۰۷'), true);
  const clean = H.normalizeAbsenceHandoverChecklist({ ...F, coverFrom: '۲۰۲۶-۱۱-۰۷', coverTo: '۲۰۲۶-۱۱-۰۹' });
  assert.equal(clean.coverFrom, '2026-11-07');
  assert.equal(clean.coverTo, '2026-11-09');
});

test('13 checklist duplicate step label (case/spacing variant) counted once, first wins', () => {
  const clean = H.normalizeAbsenceHandoverChecklist({ ...F, steps: [{ label: 'Open shop', done: true }, { label: ' open  SHOP ', done: false }] });
  assert.deepEqual(clean.steps, [{ label: 'Open shop', done: true }]);
  assert.deepEqual(H.absenceHandoverChecklistStepCounts(clean), { done: 1, missed: 0, total: 1 });
});

test('14 checklist done status variants: Done/1 done, yes still not done', () => {
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Lock', done: 'Done' }).done, true);
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Lock', done: 1 }).done, true);
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Lock', done: 'yes' }).done, false);
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Lock', done: 'to do' }).done, false);
});

test('15 checklist step index as numeric/Urdu-digit string marks that step', () => {
  assert.equal(H.setAbsenceHandoverChecklistStepDone([F], 'AHC-1', '1', true)[0].steps[1].done, true);
  assert.equal(H.setAbsenceHandoverChecklistStepDone([F], 'AHC-1', '۱', true)[0].steps[1].done, true);
  assert.deepEqual(H.setAbsenceHandoverChecklistStepDone([F], 'AHC-1', true, true), [H.normalizeAbsenceHandoverChecklist(F)]);
});

test('16 checklist CSV formula neutralised, no raw CR survives', () => {
  const csv = H.absenceHandoverChecklistCsv([{ ...F, coveringPerson: '=Saad', notes: 'x\ry' }]);
  assert.match(csv, /'=Saad/);
  assert.equal(csv.includes('\r'), false);
});

test('17 checklist entry text newline/bidi cannot forge lines; dots-only notes dropped', () => {
  const text = H.absenceHandoverChecklistEntryText({ ...F, steps: [{ label: 'Open\nForged', done: false }], notes: '...' });
  assert.equal(text.includes('\n'), false);
  assert.match(text, /Open Forged \(to do\)\.$/);
  assert.equal(text.includes('Notes:'), false);
});

test('18 checklist person identity folds case/spacing (filter + people list)', () => {
  assert.equal(H.absenceHandoverChecklistsForPerson([{ ...F, coveringPerson: 'Saad  Ahmed' }], 'saad ahmed').length, 1);
  assert.deepEqual(H.absenceHandoverChecklistCoveringPeople([F, { ...F, id: 'AHC-2', coveringPerson: 'saad  ahmed' }]), ['Saad Ahmed']);
});

test('19 archived/cancelled checklist is not counted as cover', () => {
  assert.deepEqual(H.normalizeAbsenceHandoverChecklistList([{ ...F, status: 'cancelled' }]), []);
  assert.deepEqual(H.normalizeAbsenceHandoverChecklistList([{ ...F, archived: true }]), []);
  assert.equal(H.absenceHandoverChecklistSummaryText([{ ...F, status: 'archived' }]),
    'No owner absence handover checklists recorded.');
});

test('20 checklist duplicate id case-variant refused; find/remove/set fold case', () => {
  assert.equal(H.normalizeAbsenceHandoverChecklistList([F, { ...F, id: 'ahc-1' }]).length, 1);
  assert.equal(H.recordAbsenceHandoverChecklist([F], { ...F, id: 'ahc-1' }).length, 1);
  assert.equal(H.findAbsenceHandoverChecklist([F], 'ahc-1').id, 'AHC-1');
  assert.deepEqual(H.removeAbsenceHandoverChecklist([F], 'ahc-1'), []);
  assert.equal(H.setAbsenceHandoverChecklistStepDone([F], 'ahc-1', 1, true)[0].steps[1].done, true);
});
