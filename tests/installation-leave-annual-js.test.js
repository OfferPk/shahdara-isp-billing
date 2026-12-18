import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../annual-leave-plan.js';
import * as G from '../annual-goals.js';

// Pattern-fake data only.
const saad = { id: 'ALP-1', staffMember: 'Saad Ahmed', year: 2027, blocks: [{ start: '2027-01-04', end: '2027-01-10', note: 'Winter' }] };
const ayesha = { id: 'ALP-2', staffMember: 'Ayesha', year: 2027, blocks: [{ start: '2027-01-08', end: '2027-01-12' }] };
const goal = (o = {}) => ({ id: 'AG-1', year: 2026, goal: 'Grow base', target: '150', status: 'in-progress', reviewNote: 'ok', progressNotes: [{ date: '2026-06-30', note: 'Reached.' }], ...o });

test('1 leave numeric id kept (0 real, boolean refused), find/remove/set numeric', () => {
  assert.equal(L.normalizeAnnualLeavePlan({ ...saad, id: 0 }).id, '0');
  assert.equal(L.normalizeAnnualLeavePlan({ ...saad, id: true }), null);
  assert.equal(L.findAnnualLeavePlan([{ ...saad, id: 0 }], 0).staffMember, 'Saad Ahmed');
  assert.equal(L.removeAnnualLeavePlan([{ ...saad, id: 0 }], 0).length, 0);
  assert.equal(L.setAnnualLeavePlanStatus([{ ...saad, id: 0 }], 0, 'confirmed')[0].status, 'confirmed');
});
test('2 leave Urdu/Arabic digits in year, block dates and parsed blocks read as ASCII', () => {
  assert.equal(L.foldAnnualLeavePlanYear('۲۰۲۷'), 2027);
  assert.equal(L.validAnnualLeavePlanDay('۲۰۲۷-۰۱-۰۴'), true);
  assert.deepEqual(L.parseAnnualLeavePlanBlocks('۲۰۲۷-۰۱-۰۴ to ۲۰۲۷-۰۱-۱۰, 2027-01-04 to 2027-01-10'),
    [{ start: '2027-01-04', end: '2027-01-10', note: '' }]);
  const plan = L.normalizeAnnualLeavePlan({ ...saad, year: '۲۰۲۷', blocks: [{ start: '۲۰۲۷-۰۱-۰۴', end: '٢٠٢٧-٠١-١٠' }] });
  assert.equal(plan.blocks[0].start, '2027-01-04');
  assert.equal(L.annualLeavePlanPlansForYear([saad], '۲۰۲۷').length, 1);
});
test('3 leave person identity folds case/spacing: duplicate person/year refused, lookup folds', () => {
  assert.equal(L.recordAnnualLeavePlan([saad], { ...saad, id: 'ALP-9', staffMember: 'saad   ahmed' }).length, 1);
  assert.equal(L.normalizeAnnualLeavePlanList([saad, { ...saad, id: 'ALP-9', staffMember: 'SAAD AHMED' }]).length, 1);
  assert.equal(L.annualLeavePlanPlansForStaff([saad], 'saad  ahmed').length, 1);
  assert.deepEqual(L.annualLeavePlanStaffMembers([saad, { ...saad, id: 'ALP-9', staffMember: 'saad  ahmed', year: 2028, blocks: [{ start: '2028-01-04', end: '2028-01-05' }] }]), ['Saad Ahmed']);
});
test('4 leave CSV formula cells neutralised, no raw CR survives', () => {
  const csv = L.annualLeavePlanCsv([{ ...saad, staffMember: '=2+2', note: 'a\rb @evil' }]);
  assert.match(csv, /'=2\+2/);
  assert.equal(csv.includes('\r'), false);
});
test('5 leave block note is HTML-escaped in the year view', () => {
  const html = L.annualLeavePlanYearHtml([{ ...saad, blocks: [{ start: '2027-01-04', end: '2027-01-05', note: '<script>x</script>' }] }], 2027);
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
});
test('6 leave newline/bidi in staff and notes cannot forge lines', () => {
  const plan = L.normalizeAnnualLeavePlan({ ...saad, staffMember: 'Saad\nFake: yes', note: 'a\u202E b\nc' });
  assert.equal(plan.staffMember, 'Saad Fake: yes');
  assert.equal(plan.note, 'a b c');
  assert.equal(L.annualLeavePlanPlanText(plan).includes('\n'), false);
});
test('7 leave archived/canceled read as cancelled, add no days/staff, never block re-planning', () => {
  assert.equal(L.foldAnnualLeavePlanStatus('archived'), 'cancelled');
  assert.equal(L.foldAnnualLeavePlanStatus('canceled'), 'cancelled');
  assert.equal(L.annualLeavePlanSummaryText([saad, { ...ayesha, status: 'archived' }], 2027),
    '2 plans for 2027, 1 staff member, 7 planned days, no clashes.');
  assert.equal(L.recordAnnualLeavePlan([{ ...saad, status: 'cancelled' }], { ...saad, id: 'ALP-9' }).length, 2);
});
test('8 leave duplicate id case-variant refused; find/remove/set fold case', () => {
  assert.equal(L.normalizeAnnualLeavePlanList([saad, { ...ayesha, id: 'alp-1' }]).length, 1);
  assert.equal(L.findAnnualLeavePlan([saad], 'alp-1').id, 'ALP-1');
  assert.equal(L.removeAnnualLeavePlan([saad], 'ALP-1'.toLowerCase()).length, 0);
  assert.equal(L.setAnnualLeavePlanStatus([saad], 'alp-1', 'confirmed')[0].status, 'confirmed');
});
test('9 leave status spacing folds; empty set-status never resets to planned', () => {
  assert.equal(L.foldAnnualLeavePlanStatus('called   off'), 'cancelled');
  assert.equal(L.setAnnualLeavePlanStatus([{ ...saad, status: 'confirmed' }], 'ALP-1', '')[0].status, 'confirmed');
  assert.equal(L.setAnnualLeavePlanStatus([{ ...saad, status: 'confirmed' }], 'ALP-1', '  ')[0].status, 'confirmed');
});
test('10 leave cross-year block days, bad-year summary, reversed/same-person clash text refused', () => {
  assert.equal(L.annualLeavePlanDaysInBlock({ start: '2027-12-30', end: '2028-01-02' }), 4);
  assert.equal(L.annualLeavePlanSummaryText([saad], 'soon'), 'No annual leave plans recorded.');
  assert.equal(L.annualLeavePlanClashText({ staffA: 'A', staffB: 'a', start: '2027-01-04', end: '2027-01-05' }), '');
  assert.equal(L.annualLeavePlanClashText({ staffA: 'A', staffB: 'B', start: '2027-01-10', end: '2027-01-04' }), '');
});
test('11 goals numeric id kept (0 real, boolean refused), find/remove/set/note numeric', () => {
  assert.equal(G.normalizeAnnualGoal(goal({ id: 0 })).id, '0');
  assert.equal(G.normalizeAnnualGoal(goal({ id: true })), null);
  assert.equal(G.findAnnualGoal([goal({ id: 0 })], 0).goal, 'Grow base');
  assert.equal(G.removeAnnualGoal([goal({ id: 0 })], 0).length, 0);
  assert.equal(G.setAnnualGoalStatus([goal({ id: 0 })], 0, 'done')[0].status, 'done');
  assert.equal(G.addAnnualGoalNote([goal({ id: 0, progressNotes: [] })], 0, '2026-07-01', 'Step.')[0].progressNotes.length, 1);
});
test('12 goals Urdu digits in year and note dates read as ASCII', () => {
  assert.equal(G.normalizeYear('۲۰۲۶'), 2026);
  assert.equal(G.normalizeDate('۲۰۲۶-۰۶-۳۰'), '2026-06-30');
  assert.equal(G.annualGoalsForYear([goal()], '۲۰۲۶').length, 1);
  assert.equal(G.addAnnualGoalNote([goal({ progressNotes: [] })], 'AG-1', '۲۰۲۶-۰۷-۰۱', 'Step.')[0].progressNotes[0].date, '2026-07-01');
});
test('13 goals duplicate id case-variant refused; find/remove/set fold case', () => {
  assert.equal(G.normalizeAnnualGoalList([goal(), goal({ id: 'ag-1', goal: 'Other' })]).length, 1);
  assert.equal(G.findAnnualGoal([goal()], 'ag-1').id, 'AG-1');
  assert.equal(G.removeAnnualGoal([goal()], 'ag-1').length, 0);
  assert.equal(G.setAnnualGoalStatus([goal()], 'ag-1', 'done')[0].status, 'done');
});
test('14 goals same live goal same year (case/spacing) counted once, first wins', () => {
  assert.equal(G.recordAnnualGoal([goal()], goal({ id: 'AG-2', goal: 'grow   base' })).length, 1);
  const list = G.normalizeAnnualGoalList([goal(), goal({ id: 'AG-2', goal: 'GROW BASE' })]);
  assert.equal(list.length, 1);
  assert.equal(G.recordAnnualGoal([goal()], goal({ id: 'AG-2', year: 2027 })).length, 2);
});
test('15 goals status spacing/underscore variants fold, never resurrect as not-started', () => {
  assert.equal(G.normalizeStatus('in progress'), 'in-progress');
  assert.equal(G.normalizeStatus('in_progress'), 'in-progress');
  assert.equal(G.normalizeStatus('finished'), 'not-started');
  assert.equal(G.annualGoalsByStatus([goal()], 'in progress').length, 1);
  assert.equal(G.setAnnualGoalStatus([goal()], 'AG-1', 'not started')[0].status, 'not-started');
});
test('16 goals CSV formula cells neutralised, no raw CR survives', () => {
  const csv = G.annualGoalsCsv([goal({ goal: '=2+2', reviewNote: 'a\rb' })]);
  assert.match(csv, /"'=2\+2"/);
  assert.equal(csv.includes('\r'), false);
});
test('17 goals HTML escape covers single quote', () => {
  assert.match(G.annualGoalHtml(goal({ goal: "O'Brien <b>" })), /O&#39;Brien &lt;b&gt;/);
});
test('18 goals newline/bidi in goal and notes cannot forge lines', () => {
  const entry = G.normalizeAnnualGoal(goal({ goal: 'Grow\nStatus: done', reviewNote: 'a\u202Eb' }));
  assert.equal(entry.goal, 'Grow Status: done');
  assert.equal(entry.reviewNote, 'ab');
});
test('19 goals archived stays archived history, never counted not-started, never blocks retry', () => {
  assert.equal(G.normalizeAnnualGoal(goal({ status: 'archived' })).status, 'archived');
  assert.equal(G.annualGoalSummaryText([goal({ status: 'archived' })]), '1 archived annual goal.');
  assert.match(G.annualGoalSummaryText([goal(), goal({ id: 'AG-2', goal: 'Old', status: 'cancelled' })]), /, 1 archived\.$/);
  assert.equal(G.recordAnnualGoal([goal({ status: 'archived' })], goal({ id: 'AG-2' })).length, 2);
  assert.equal(G.annualGoalsByStatus([goal({ status: 'archived' })], 'archived').length, 1);
});
test('20 goals duplicate progress note counted once, notes date-ordered, numeric target kept', () => {
  assert.equal(G.addAnnualGoalNote([goal()], 'AG-1', '2026-06-30', 'reached.')[0].progressNotes.length, 1);
  const entry = G.normalizeAnnualGoal(goal({ target: 150, progressNotes: [
    { date: '2026-09-01', note: 'b' }, { date: '2026-01-01', note: 'a' }, { date: '2026-01-01', note: 'A' },
  ] }));
  assert.deepEqual(entry.progressNotes.map((n) => n.date), ['2026-01-01', '2026-09-01']);
  assert.equal(entry.target, '150');
  assert.equal(G.normalizeAnnualGoal(goal({ target: true })).target, '');
});
