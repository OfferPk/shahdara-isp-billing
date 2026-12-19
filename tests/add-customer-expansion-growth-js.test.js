import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXPANSION_STEP_IDS,
  expansionAreaKey,
  normalizeExpansionTick,
  buildExpansionChecklist,
  normalizeExpansionChecklists,
  tickExpansionStep,
  expansionChecklistCsv,
} from '../expansion-checklist.js';
import {
  normalizeMilestone,
  normalizeMilestoneList,
  setMilestoneStatus,
  milestonesByStatus,
  milestonePositionText,
  milestoneHtml,
  milestoneCsv,
} from '../growth-milestone.js';
import {
  validGrowthFundingDate,
  normalizeGrowthFundingNote,
  normalizeGrowthFundingList,
  growthFundingSources,
  growthFundingCsv,
} from '../growth-funding.js';

const allTicks = () => EXPANSION_STEP_IDS.map((id) => ({
  stepId: id, completed: true, date: '2026-03-01', by: 'Owner',
}));
const ms = (o = {}) => ({
  id: 'GM-1', milestone: 'Alpha goal', target: '250 customers',
  current: '', linkedCount: '', order: 1, status: 'not-started', note: '', ...o,
});
const fn = (o = {}) => ({
  id: 'GF-1', date: '2026-11-02', amount: 5000, source: 'Shop cash', runningTotal: 5000, ...o,
});

test('Urdu/Arabic/fullwidth digits fold in dates, amounts and order', () => {
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '۲۰۲۶-۰۳-۰۵' }).date, '2026-03-05');
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '２０２６-０３-０５' }).date, '2026-03-05');
  assert.equal(normalizeMilestone(ms({ order: '۲' })).order, 2);
  const note = normalizeGrowthFundingNote(fn({ date: '۲۰۲۶-۱۱-۰۲', amount: '۵۰۰۰', runningTotal: '５０００' }));
  assert.equal(note.date, '2026-11-02');
  assert.equal(note.amount, 5000);
  assert.equal(validGrowthFundingDate('۲۰۲۶-۱۱-۰۲'), true);
});

test('placeholder-as-empty refused in required fields', () => {
  assert.equal(buildExpansionChecklist('not set', allTicks(), 'go'), null);
  assert.equal(normalizeMilestone(ms({ id: 'not set' })), null);
  assert.equal(normalizeMilestone(ms({ milestone: 'N/A' })), null);
  assert.equal(normalizeMilestone(ms({ target: '-' })), null);
  assert.equal(normalizeGrowthFundingNote(fn({ id: 'not set' })), null);
  assert.equal(normalizeGrowthFundingNote(fn({ source: 'N/A' })), null);
});

test('placeholder optional fields read as empty; placeholder note never makes ready', () => {
  const built = buildExpansionChecklist('Bani', allTicks(), 'N/A');
  assert.equal(built.goNoGoNote, null);
  assert.equal(built.ready, false);
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, by: 'not set' }).by, null);
  const m = normalizeMilestone(ms({ current: 'not set', linkedCount: 'N/A', note: '-' }));
  assert.equal(m.current, '');
  assert.equal(m.linkedCount, '');
  assert.equal(m.note, '');
});

test('step, status and completed spellings fold to canonical', () => {
  assert.equal(normalizeExpansionTick({ stepId: 'Survey', completed: true }).stepId, 'survey');
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: 'True' }).completed, true);
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: 'yes' }).completed, true);
  assert.equal(normalizeMilestone(ms({ status: 'Done' })).status, 'done');
  assert.equal(normalizeMilestone(ms({ status: 'in_progress' })).status, 'in-progress');
  assert.equal(setMilestoneStatus([ms()], 'GM-1', 'Done')[0].status, 'done');
  assert.equal(milestonesByStatus([ms({ status: 'done' })], 'Done').length, 1);
});

test('year 0000 dates refused', () => {
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '0000-01-01' }).date, null);
  assert.equal(validGrowthFundingDate('0000-01-01'), false);
  assert.equal(normalizeGrowthFundingNote(fn({ date: '0000-01-01' })), null);
});

test('zero-width/bidi marks cannot forge a second area, id or source', () => {
  assert.equal(expansionAreaKey('Bani\u200b'), expansionAreaKey('Bani'));
  assert.equal(normalizeExpansionChecklists([
    { area: 'Bani', ticks: [] },
    { area: 'Bani\u200b', ticks: allTicks(), note: 'go' },
  ]).length, 1);
  assert.equal(normalizeMilestoneList([ms(), ms({ id: 'GM-1\u200b', milestone: 'Forged' })]).length, 1);
  assert.equal(normalizeGrowthFundingList([fn(), fn({ id: 'GF-1\u200b', amount: 9000, runningTotal: 9000 })]).length, 1);
  assert.equal(growthFundingSources([fn(), fn({ id: 'GF-2', source: 'Shop cash\u200b' })]).length, 1);
});

test('CSV formula guard on all three exports', () => {
  assert.ok(!expansionChecklistCsv([{ area: '=cmd', ticks: [], note: '+evil' }]).split('\n')[1].startsWith('='));
  assert.ok(expansionChecklistCsv([{ area: 'Bani', ticks: [], note: '=evil' }]).includes("'=evil"));
  assert.ok(milestoneCsv([ms({ milestone: '=cmd' })]).includes("'=cmd"));
  assert.ok(growthFundingCsv([fn({ source: '=cmd' })]).includes("'=cmd"));
});

test('tick on a damaged checklist does not crash', () => {
  const damaged = { area: 'Bani', steps: 'bad' };
  assert.equal(tickExpansionStep(damaged, 'survey', {}), damaged);
});

test('unticked tick carries no date or by', () => {
  const tick = normalizeExpansionTick({ stepId: 'survey', completed: false, date: '2026-03-01', by: 'Owner' });
  assert.equal(tick.date, null);
  assert.equal(tick.by, null);
});

test('milestone order refuses boolean, hex and exponent spellings', () => {
  assert.equal(normalizeMilestone(ms({ order: true })).order, null);
  assert.equal(normalizeMilestone(ms({ order: '0x2' })).order, null);
  assert.equal(normalizeMilestone(ms({ order: '2e0' })).order, null);
  assert.equal(normalizeMilestone(ms({ order: '3' })).order, 3);
});

test('milestone HTML escapes single quotes', () => {
  assert.ok(milestoneHtml(ms({ note: "it's" })).includes('&#39;'));
});

test('milestone position text is null-safe', () => {
  assert.equal(milestonePositionText(null), 'No current position entered');
});

test('unsafe-integer funding amounts refused', () => {
  assert.equal(normalizeGrowthFundingNote(fn({
    amount: '99999999999999999999', runningTotal: '99999999999999999999',
  })), null);
});
