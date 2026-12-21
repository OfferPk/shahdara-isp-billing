import test from 'node:test';
import assert from 'node:assert/strict';

import * as C from '../absence-cover.js';
import * as H from '../absence-handover-checklist.js';
import * as G from '../annual-goals.js';
import * as L from '../annual-leave-plan.js';
import * as S from '../annual-summary.js';

// Slot 6 Installation re-audit pins (pattern-fake dummy data only):
// placeholder people/goals/labels, fullwidth/tatweel/zero-width shapes,
// gone variants, absurd years, hidden CSV formulas, frozen-wins.
const TAT = 'ـ';
const ZW = '​';

test('1 cover placeholder person refused, gap stays open, real name kept', () => {
  for (const coverPerson of ['Unknown', 'N/A', '-', 'Unknown Person']) {
    assert.equal(C.normalizeCoverPeriod({ id: 'c1', coverPerson, fromDate: '2026-01-01', toDate: '2026-01-02' }), null);
  }
  assert.notEqual(C.normalizeCoverPeriod({ id: 'c1', coverPerson: 'Noor Ahmed', fromDate: '2026-01-01', toDate: '2026-01-02' }), null);
  assert.equal(C.coverGaps([{ id: 'c1', coverPerson: 'Unknown', fromDate: '2026-01-01', toDate: '2026-01-02' }], '2026-01-01', '2026-01-02').length, 1);
});

test('2 cover fullwidth date reads, fullwidth id dedupes, display id kept', () => {
  assert.equal(C.validCoverDate('２０２６-０１-０５'), true);
  assert.equal(C.normalizeCoverList([
    { id: 'Ｃ-７', coverPerson: 'Dummy One', fromDate: '２０２６-０１-０１', toDate: '2026-01-02' },
    { id: 'C-7', coverPerson: 'Dummy Two', fromDate: '2026-01-03', toDate: '2026-01-04' },
  ]).length, 1);
  assert.equal(C.findCoverPeriod([{ id: 'Ｃ-７', coverPerson: 'Dummy One', fromDate: '2026-01-01', toDate: '2026-01-02' }], 'C-7').id, 'Ｃ-７');
});

test('3 cover gone variants cover nothing, negations kept', () => {
  const base = { id: 'c1', coverPerson: 'Dummy One', fromDate: '2026-01-01', toDate: '2026-01-02' };
  for (const extra of [{ deletedAt: '2026-01-03' }, { isDeleted: true }, { status: 'deleted' },
    { status: 'voided' }, { archived: 'yes' }, { status: 'archived.' }]) {
    assert.equal(C.normalizeCoverPeriod({ ...base, ...extra }), null);
  }
  assert.notEqual(C.normalizeCoverPeriod({ ...base, deletedAt: 'not deleted' }), null);
  assert.notEqual(C.normalizeCoverPeriod({ ...base, archived: 'no' }), null);
});

test('4 cover tatweel name is one person, stored spelling kept', () => {
  const list = [
    { id: 'c1', coverPerson: `س${TAT}عد`, fromDate: '2026-01-01', toDate: '2026-01-02' },
    { id: 'c2', coverPerson: 'سعد', fromDate: '2026-01-03', toDate: '2026-01-04' },
  ];
  assert.match(C.coverSummaryText(list), /across 1 person/);
  assert.equal(C.coverPeriodsForPerson(list, 'سعد').length, 2);
  assert.equal(C.normalizeCoverList(list)[0].coverPerson, `س${TAT}عد`);
});

test('5 checklist placeholder person or step label refused', () => {
  const base = { id: 'h1', coverFrom: '2026-01-01', coverTo: '2026-01-02', coveringPerson: 'Dummy One', steps: [{ label: 'Check bills' }] };
  assert.equal(H.normalizeAbsenceHandoverChecklist({ ...base, coveringPerson: 'Unknown' }), null);
  assert.equal(H.normalizeAbsenceHandoverChecklist({ ...base, steps: [{ label: 'TBD' }] }), null);
  assert.equal(H.normalizeAbsenceHandoverChecklist({ ...base, steps: [{ label: '-' }] }), null);
  assert.notEqual(H.normalizeAbsenceHandoverChecklist(base), null);
});

test('6 checklist done shapes count done, false shapes never do', () => {
  for (const done of ['true', 'completed', 'done.']) {
    assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Check bills', done }).done, true);
  }
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Check bills', done: 'false' }).done, false);
  assert.equal(H.normalizeAbsenceHandoverChecklistStep({ label: 'Check bills', done: 'no' }).done, false);
});

test('7 checklist duplicate step shapes dedupe, first spelling kept', () => {
  const c = H.normalizeAbsenceHandoverChecklist({
    id: 'h1', coverFrom: '2026-01-01', coverTo: '2026-01-02', coveringPerson: 'Dummy One',
    steps: [{ label: `چ${TAT}یک بل` }, { label: 'چیک بل' }, { label: 'Ｃｈｅｃｋ bills' }, { label: 'Check bills' }],
  });
  assert.equal(c.steps.length, 2);
  assert.equal(c.steps[0].label, `چ${TAT}یک بل`);
});

test('8 checklist gone variants excluded, negation kept', () => {
  const base = { id: 'h1', coverFrom: '2026-01-01', coverTo: '2026-01-02', coveringPerson: 'Dummy One', steps: [{ label: 'Check bills' }] };
  for (const extra of [{ deletedAt: '2026-01-03' }, { isDeleted: true }, { status: 'deleted' },
    { status: 'voided' }, { archived: 'yes' }]) {
    assert.equal(H.normalizeAbsenceHandoverChecklist({ ...base, ...extra }), null);
  }
  assert.notEqual(H.normalizeAbsenceHandoverChecklist({ ...base, archived: 'no' }), null);
});

test('9 goals placeholder refused, shaped duplicates are one goal', () => {
  assert.equal(G.normalizeAnnualGoal({ id: 'g1', year: 2026, goal: 'Unknown' }), null);
  assert.equal(G.normalizeAnnualGoal({ id: 'g1', year: 2026, goal: '-' }), null);
  assert.equal(G.normalizeAnnualGoalList([
    { id: 'g1', year: 2026, goal: `Add ${ZW}customers` },
    { id: 'g2', year: 2026, goal: 'Add customers' },
    { id: 'g3', year: 2026, goal: `بڑ${TAT}ھانا` },
    { id: 'g4', year: 2026, goal: 'بڑھانا' },
  ]).length, 2);
});

test('10 goals gone status stays archived history, never not-started', () => {
  for (const status of ['deleted', 'voided', 'archived.', 'cancelled.']) {
    assert.equal(G.normalizeStatus(status), 'archived');
  }
  assert.match(G.annualGoalSummaryText([{ id: 'g1', year: 2026, goal: 'Dummy goal', status: 'deleted' }]), /1 archived/);
  assert.equal(G.normalizeStatus('in progress'), 'in-progress');
});

test('11 goals note date bounds and slash/dot/fullwidth shapes', () => {
  const g = G.normalizeAnnualGoal({
    id: 'g1', year: 2026, goal: 'Dummy goal',
    progressNotes: [
      { date: '9999-01-01', note: 'absurd' }, { date: '2026/01/05', note: 'slash' },
      { date: '2026.01.06', note: 'dot' }, { date: '２０２６-０１-０７', note: 'fullwidth' },
    ],
  });
  assert.deepEqual(g.progressNotes.map((n) => n.date), ['2026-01-05', '2026-01-06', '2026-01-07']);
  assert.equal(G.normalizeDate('1800-01-01'), null);
});

test('12 goals throwing getter refuses one record, list survives', () => {
  const bad = { id: 'g1', year: 2026, goal: 'Dummy goal' };
  Object.defineProperty(bad, 'progressNotes', { get() { throw new Error('boom'); } });
  const list = G.normalizeAnnualGoalList([bad, { id: 'g2', year: 2026, goal: 'Other goal' }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'g2');
});

test('13 leave placeholder staff refused, shaped duplicate keeps one plan', () => {
  const base = { id: 'p1', staffMember: 'Dummy One', year: 2026, blocks: [{ start: '2026-01-01', end: '2026-01-02' }] };
  assert.equal(L.normalizeAnnualLeavePlan({ ...base, staffMember: 'Unknown' }), null);
  assert.equal(L.normalizeAnnualLeavePlanList([base,
    { ...base, id: 'p2', staffMember: `Dummy${ZW} One` },
    { ...base, id: 'p3', staffMember: `س${TAT}عد` },
    { ...base, id: 'p4', staffMember: 'سعد' }]).length, 2);
});

test('14 leave parse refuses overlapping blocks, disjoint parse kept', () => {
  assert.equal(L.parseAnnualLeavePlanBlocks('2026-01-01 to 2026-01-05, 2026-01-03 to 2026-01-04'), null);
  assert.ok(Array.isArray(L.parseAnnualLeavePlanBlocks('2026-01-01 to 2026-01-02, 2026-01-03')));
});

test('15 leave absurd year and span refused, ordinary counts kept', () => {
  assert.equal(L.foldAnnualLeavePlanYear(9999), null);
  assert.equal(L.foldAnnualLeavePlanYear(1800), null);
  assert.equal(L.annualLeavePlanDaysInBlock({ start: '1800-01-01', end: '9999-12-31' }), 0);
  assert.equal(L.annualLeavePlanDaysInBlock({ start: '2026-01-01', end: '2026-01-03' }), 3);
  assert.equal(L.foldAnnualLeavePlanYear(2026), 2026);
});

test('16 leave CSV formula behind zero-width or BOM is defused', () => {
  const plan = (note) => [{ id: 'p1', staffMember: 'Dummy One', year: 2026, blocks: [{ start: '2026-01-01', end: '2026-01-02' }], note }];
  assert.ok(L.annualLeavePlanCsv(plan(`${ZW}=cmd`)).includes(`'${ZW}=cmd`));
  assert.ok(L.annualLeavePlanCsv(plan('﻿=cmd')).includes("'=cmd"));
});

test('17 summary frozen row wins over an earlier live duplicate', () => {
  const v = S.buildAnnualSummary({
    year: '2026',
    months: [
      { month: '2026-01', collections: 100, expenses: 10, newCustomers: 1, departed: 0, live: true },
      { month: '2026-01', collections: 200, expenses: 20, newCustomers: 2, departed: 0, snapshotClosed: true },
    ],
  });
  assert.equal(v.collectionsTotal, 200);
  assert.equal(v.liveMonths.length, 0);
  assert.equal(v.months[0].snapshotClosed, true);
  assert.ok(v.duplicateMonths.includes('2026-01'));
});

test('18 summary gone month rows never count and are named ignored', () => {
  const mk = (extra) => S.buildAnnualSummary({
    year: '2026',
    months: [{ month: '2026-01', collections: 100, expenses: 10, newCustomers: 1, departed: 0, snapshotClosed: true, ...extra }],
  });
  for (const status of ['cancelled', 'voided', 'archived.', 'deleted.']) {
    const v = mk({ status });
    assert.equal(v.collectionsTotal, 0);
    assert.ok(v.ignored.some((x) => x.includes('2026-01')));
  }
  assert.equal(mk({ deletedAt: '2026-02-01' }).collectionsTotal, 0);
  assert.equal(mk({}).collectionsTotal, 100);
});

test('19 summary malformed comma figure unusable, fullwidth figure reads', () => {
  const v = S.buildAnnualSummary({
    year: '2026',
    months: [{ month: '2026-01', collections: '1,,2', expenses: '１００', newCustomers: 1, departed: 0, snapshotClosed: true }],
  });
  assert.ok(v.unusable.includes('2026-01: collections'));
  assert.equal(v.expensesTotal, 100);
  assert.equal(v.collectionsTotal, 0);
});

test('20 summary renderer complete only on real true', () => {
  const view = {
    year: '2026', months: [], complete: 'false', monthsCovered: 3,
    collectionsTotal: 0, expensesTotal: 0, netTotal: 0, newTotal: 0, departedTotal: 0,
    yearStart: 0, yearEnd: 0, growth: 0, annualChurnRatePercent: 0,
  };
  const t = S.annualSummaryText(view);
  assert.ok(t.includes('Incomplete'));
  assert.ok(!t.includes('Complete: all twelve'));
});
