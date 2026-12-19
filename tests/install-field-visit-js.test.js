import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVisitTime, normalizeVisitTimeList, routeDayTotals,
  formatMinutes, visitTimeCsv, visitTimeAllHtml,
} from '../visit-times.js';
import {
  validFieldTrainingDate, normalizeFieldTrainingList, recordFieldTraining,
  annotateFieldTraining, unrecordedFieldSkills, fieldTrainingCsv,
} from '../field-training.js';
import {
  FIELD_VIEW_OUTCOMES, fieldViewClassFor, fieldViewOutcomeButton,
  fieldViewRouteOutcomeButtons,
} from '../field-view.js';

const vt = (over = {}) => ({
  id: 'VT-1', visitId: 'V-9', date: '2026-12-19',
  departureTime: '09:00', arrivalTime: '09:40', finishTime: '10:10',
  travelNote: 'pole gali', ...over,
});
const ft = (over = {}) => ({
  id: 'FT-1', technician: 'Saad', skill: 'Splicing', date: '2026-12-10',
  observedBy: 'Aqib', note: 'Closure band kiya', ...over,
});

// 1 Urdu/Arabic digits in visit date+times normalise, not rejected.
test('1 visit-times Urdu digits', () => {
  const r = normalizeVisitTime(vt({ date: '۲۰۲۶-۱۲-۱۹', departureTime: '۰۹:۰۰', arrivalTime: '٠٩:٤٠' }));
  assert.equal(r.date, '2026-12-19');
  assert.equal(r.departureTime, '09:00');
  assert.equal(r.arrivalTime, '09:40');
});
// 2 Duplicate id rows in a stored list never double-count totals.
test('2 visit-times duplicate id dedupe', () => {
  assert.equal(normalizeVisitTimeList([vt(), vt()]).length, 1);
  assert.equal(routeDayTotals([vt(), vt()], '2026-12-19').travelMinutes, 40);
});
// 3 formatMinutes: negative/bool/Infinity/float never nonsense.
test('3 formatMinutes guards', () => {
  assert.equal(formatMinutes(-30), '0 min');
  assert.equal(formatMinutes(true), '0 min');
  assert.equal(formatMinutes(Infinity), '0 min');
  assert.equal(formatMinutes(45.9), '45 min');
  assert.equal(formatMinutes('90'), '0 min');
});
// 4 CSV formula injection in note/id is neutralised.
test('4 visit-times CSV formula guard', () => {
  const csv = visitTimeCsv([vt({ travelNote: '=2+5' })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(!csv.split('\n')[1].includes(',='));
});
// 5 HTML escape covers single quote too.
test('5 visit-times esc single quote', () => {
  const html = visitTimeAllHtml([vt({ travelNote: "a'b" })]);
  assert.ok(html.includes('a&#39;b'));
});
// 6 Placeholder id/visitId refused; placeholder note stored empty.
test('6 visit-times placeholders', () => {
  assert.equal(normalizeVisitTime(vt({ id: 'unknown' })), null);
  assert.equal(normalizeVisitTime(vt({ visitId: '-' })), null);
  assert.equal(normalizeVisitTime(vt({ travelNote: 'n/a' })).travelNote, '');
});
// 7 Urdu-digit training date valid + normalised on record.
test('7 field-training Urdu digits', () => {
  assert.equal(validFieldTrainingDate('۲۰۲۶-۱۲-۱۰'), true);
  assert.equal(normalizeFieldTrainingList([ft({ date: '۲۰۲۶-۱۲-۱۰' })])[0].date, '2026-12-10');
});
// 8 Placeholder technician/skill/observer/note refused.
test('8 field-training placeholders', () => {
  for (const k of ['technician', 'skill', 'observedBy', 'note']) {
    assert.equal(recordFieldTraining([], ft({ [k]: 'unknown' })), null, k);
  }
});
// 9 One note per technician+skill also in a stored list (not only record).
test('9 field-training pair dedupe in list', () => {
  const rows = normalizeFieldTrainingList([ft(), ft({ id: 'FT-2', technician: ' saad ', skill: 'SPLICING' })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'FT-1');
});
// 10 Follow-up before training date / duplicate follow-up dropped.
test('10 field-training follow-up order+dedupe', () => {
  const rows = normalizeFieldTrainingList([ft({
    followUps: [
      { date: '2026-12-01', note: 'pehle' },
      { date: '2026-12-12', note: 'dobara' },
      { date: '2026-12-12', note: 'dobara' },
      { date: '2026-12-13', note: 'n/a' },
    ],
  })]);
  assert.deepEqual(rows[0].followUps, [{ date: '2026-12-12', note: 'dobara' }]);
});
// 11 Annotate failure on a dirty list returns clean rows, never the dirty input.
test('11 annotate dirty list', () => {
  const dirty = [ft(), { id: 'bad' }];
  const out = annotateFieldTraining(dirty, 'FT-1', { date: 'bad', note: 'x' });
  assert.equal(out.length, 1);
  assert.notEqual(out, dirty);
});
// 12 Unrecorded skills: case-variant duplicates listed once.
test('12 unrecorded skills dedupe', () => {
  assert.deepEqual(
    unrecordedFieldSkills([ft()], 'Saad', ['Splicing', 'Pole work', 'pole work', 'unknown']),
    ['Pole work'],
  );
});
// 13 Training CSV formula injection neutralised.
test('13 field-training CSV formula guard', () => {
  const csv = fieldTrainingCsv([ft({ note: '=SUM(A1:A2)' })]);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
});
// 14 Only boolean true enables big field view ('false' string must not).
test('14 field-view class strict true', () => {
  assert.equal(fieldViewClassFor('false'), '');
  assert.equal(fieldViewClassFor(1), '');
  assert.equal(fieldViewClassFor(true), 'field-view-big');
});
// 15 Catalogue entries frozen against mutation.
test('15 field-view entries frozen', () => {
  assert.ok(FIELD_VIEW_OUTCOMES.every((e) => Object.isFrozen(e)));
});
// 16 Outcome/activeOutcome trim+case normalised.
test('16 field-view outcome normalise', () => {
  const html = fieldViewOutcomeButton({ outcome: ' Paid ', customerId: 'C-1', activeOutcome: 'PAID' });
  assert.ok(html.includes('data-set-outcome="paid"'));
  assert.ok(html.includes('is-active'));
  assert.ok(html.includes('aria-pressed="true"'));
});
// 17 No button/row without a real customer id.
test('17 field-view customer id guard', () => {
  assert.equal(fieldViewOutcomeButton({ outcome: 'paid', customerId: '  ' }), '');
  assert.equal(fieldViewOutcomeButton({ outcome: 'paid', customerId: 'unknown' }), '');
  assert.equal(fieldViewRouteOutcomeButtons({ customerId: '' }), '');
});
// 18 Route row active partial normalised too.
test('18 field-view route active normalise', () => {
  const html = fieldViewRouteOutcomeButtons({ activeOutcome: ' Partial ', customerId: 'C-1' });
  assert.equal((html.match(/is-active/g) || []).length, 1);
  assert.ok(html.includes('data-set-outcome="partial"'));
});
