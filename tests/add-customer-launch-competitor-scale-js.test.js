// Add Customer launch-checklist / competitor-price / scale-readiness JS
// batch pins (pattern-fake data only). 18 fixes: digit-fold + year-0000
// date guards, placeholder-as-empty, invisible/bidi forge cleaning,
// done-before-approved, complete-terminal + stale reason, follow-up
// dedupe, CSV formula guards, unsafe price, duplicate sighting,
// scale list id dedupe, status/area cleaning, damaged-row crash guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../launch-checklist.js';
import * as C from '../competitor-price.js';
import * as S from '../scale-readiness-checklist.js';

const launch = (o = {}) => ({ id: 'LC-1', mohalla: 'Fake Mohalla', approvedDate: '2026-11-01',
  steps: [{ step: 'First connections', owner: 'Fake Owner', doneDate: '2026-11-05' },
          { step: 'Collector route', owner: 'Fake Owner', doneDate: '' }], ...o });
const note = (o = {}) => ({ id: 'CPN-1', competitor: 'FakeNet', package: '10 Mbps', price: 1800,
  dateSeen: '2026-11-02', source: 'Poster', recordedBy: 'Fake Person', ...o });
const scale = (o = {}) => ({ id: 'SCL-1', reviewDate: '2026-11-06', reviewer: 'Fake Reviewer',
  items: S.SCALE_READINESS_CHECKLIST_AREAS.map((a) => ({ area: a.key, status: 'ready', note: '' })), ...o });

test('fix1 launch dates fold Urdu/fullwidth digits and refuse year 0000', () => {
  assert.equal(L.recordLaunchChecklist([], launch({ approvedDate: '۲۰۲۶-۱۱-۰۱' })).length, 1);
  assert.equal(L.recordLaunchChecklist([], launch({ steps: [{ step: 'A step', owner: 'Fake', doneDate: '２０２６-１１-０５' }] }))[0].steps[0].doneDate, '2026-11-05');
  assert.equal(L.validLaunchChecklistDate('0000-01-01'), false);
  assert.equal(L.recordLaunchChecklist([], launch({ approvedDate: '0000-11-01' })).length, 0);
});

test('fix2 launch placeholder mohalla/step/owner/reason are empty', () => {
  assert.equal(L.recordLaunchChecklist([], launch({ mohalla: 'not set' })).length, 0);
  assert.equal(L.recordLaunchChecklist([], launch({ steps: [{ step: '-', owner: 'Fake', doneDate: '' }] })).length, 0);
  assert.equal(L.recordLaunchChecklist([], launch({ steps: [{ step: 'A step', owner: 'unknown', doneDate: '' }] })).length, 0);
  const list = L.recordLaunchChecklist([], launch());
  assert.equal(L.completeLaunchChecklist(list, 'LC-1', 'not set')[0].complete, false);
  assert.equal(L.recordLaunchChecklist([], launch({ complete: true, incompleteReason: 'n/a' })).length, 0);
});

test('fix3 launch invisible/bidi forge cannot duplicate mohalla or step', () => {
  const list = L.recordLaunchChecklist([], launch());
  assert.equal(L.recordLaunchChecklist(list, launch({ id: 'LC-2', mohalla: 'Fake\u200b Mohalla' })).length, 1);
  assert.equal(L.recordLaunchChecklist([], launch({ steps: [
    { step: 'A step', owner: 'Fake', doneDate: '' },
    { step: 'A\u202e step', owner: 'Fake', doneDate: '' }] })).length, 0);
});

test('fix4 launch step cannot be done before approval', () => {
  assert.equal(L.recordLaunchChecklist([], launch({ steps: [{ step: 'A step', owner: 'Fake', doneDate: '2026-10-01' }] })).length, 0);
  const list = L.recordLaunchChecklist([], launch());
  assert.equal(L.tickLaunchChecklistStep(list, 'LC-1', 'Collector route', '2026-10-01')[0].steps[1].doneDate, '');
});

test('fix5 launch complete is terminal and stale reason is cleared', () => {
  const done = L.completeLaunchChecklist(L.recordLaunchChecklist([], launch()), 'LC-1', 'Rain delay');
  assert.equal(L.tickLaunchChecklistStep(done, 'LC-1', 'Collector route', '2026-11-07')[0].steps[1].doneDate, '');
  assert.equal(L.recordLaunchChecklist([], launch({ incompleteReason: 'Old reason' }))[0].incompleteReason, '');
  assert.equal(L.recordLaunchChecklist([], launch({ complete: true, incompleteReason: 'Old reason',
    steps: [{ step: 'A step', owner: 'Fake', doneDate: '2026-11-05' }] }))[0].incompleteReason, '');
});

test('fix6 launch follow-ups dedupe and placeholder notes are refused', () => {
  let list = L.recordLaunchChecklist([], launch());
  list = L.addLaunchChecklistNote(list, 'LC-1', '2026-11-08', 'Walk done');
  list = L.addLaunchChecklistNote(list, 'LC-1', '2026-11-08', 'Walk done');
  assert.equal(list[0].followups.length, 1);
  assert.equal(L.addLaunchChecklistNote(list, 'LC-1', '2026-11-09', 'not set')[0].followups.length, 1);
});

test('fix7 launch CSV formula cells are guarded', () => {
  assert.ok(L.launchChecklistCsv([launch({ mohalla: '=2+2 Fake' })]).includes('"\'=2+2 Fake"'));
});

test('fix8 competitor price/date fold Urdu/Arabic digits, year 0000 refused', () => {
  assert.equal(C.normalizeCompetitorPriceNote(note({ price: '۱۸۰۰' })).price, 1800);
  assert.equal(C.normalizeCompetitorPriceNote(note({ dateSeen: '٢٠٢٦-١١-٠٢' })).dateSeen, '2026-11-02');
  assert.equal(C.validCompetitorPriceDay('0000-01-01'), false);
});

test('fix9 competitor unsafe price is refused', () => {
  assert.equal(C.normalizeCompetitorPriceNote(note({ price: '99999999999999999999' })), null);
  assert.equal(C.normalizeCompetitorPriceNote(note({ price: 9007199254740992 })), null);
});

test('fix10 competitor placeholder fields are empty', () => {
  for (const key of ['competitor', 'package', 'source', 'recordedBy']) {
    assert.equal(C.normalizeCompetitorPriceNote(note({ [key]: 'not set' })), null, key);
  }
});

test('fix11 competitor invisible forge and duplicate sighting dedupe', () => {
  assert.equal(C.competitorPriceCompetitors([note(), note({ id: 'CPN-2', competitor: 'Fake\u200bNet', dateSeen: '2026-11-03' })]).length, 1);
  assert.equal(C.normalizeCompetitorPriceNoteList([note(), note({ id: 'CPN-2' })]).length, 1);
  assert.equal(C.recordCompetitorPriceNote([note()], note({ id: 'CPN-2', competitor: 'fakenet' })).length, 1);
});

test('fix12 competitor CSV formula cells are guarded', () => {
  assert.ok(C.competitorPriceNoteCsv([note({ competitor: '=cmd Fake' })]).includes('"\'=cmd Fake"'));
});

test('fix13 scale list dedupes duplicate ids, first stays', () => {
  assert.equal(S.normalizeScaleReadinessChecklistList([scale(), scale({ reviewer: 'Other Fake' })]).length, 1);
  assert.equal(S.scaleReadinessChecklistCountsAll([scale(), scale()]).total, 1);
});

test('fix14 scale placeholder reviewer and gap note are empty', () => {
  assert.equal(S.normalizeScaleReadinessChecklist(scale({ reviewer: 'not set' })), null);
  const items = scale().items;
  items[0] = { area: 'portsFree', status: 'gap', note: 'n/a' };
  assert.equal(S.normalizeScaleReadinessChecklist(scale({ items })), null);
});

test('fix15 scale review date folds Urdu digits, year 0000 refused', () => {
  assert.equal(S.normalizeScaleReadinessChecklist(scale({ reviewDate: '۲۰۲۶-۱۱-۰۶' })).reviewDate, '2026-11-06');
  assert.equal(S.validScaleReadinessChecklistDay('0000-01-01'), false);
});

test('fix16 scale status bool/invisible and area-key invisible are cleaned', () => {
  assert.equal(S.foldScaleReadinessChecklistStatus(true), 'ready');
  assert.equal(S.foldScaleReadinessChecklistStatus(false), 'gap');
  assert.equal(S.foldScaleReadinessChecklistStatus('ready\u200b'), 'ready');
  const items = scale().items;
  items[0] = { area: 'portsFree\u200b', status: 'ready', note: '' };
  assert.ok(S.normalizeScaleReadinessChecklist(scale({ items })));
});

test('fix17 scale CSV formula guard and CR quoting', () => {
  assert.ok(S.scaleReadinessChecklistCsv([scale({ reviewer: '=cmd Fake' })]).includes("'=cmd Fake"));
  const items = scale().items;
  items[0] = { area: 'portsFree', status: 'gap', note: 'line1\rline2' };
  assert.ok(S.scaleReadinessChecklistCsv([scale({ items })]).includes('"gap: line1\rline2"'));
});

test('fix18 damaged rows are dropped, never crash the whole list', () => {
  const evil = {};
  Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  assert.equal(L.normalizeLaunchChecklistList([evil, launch()]).length, 1);
  assert.equal(C.normalizeCompetitorPriceNoteList([evil, note()]).length, 1);
  assert.equal(S.normalizeScaleReadinessChecklistList([evil, scale()]).length, 1);
});
