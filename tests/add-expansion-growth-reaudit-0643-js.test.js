import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPANSION_STEP_IDS, buildExpansionChecklist, normalizeExpansionChecklists, normalizeExpansionTick, expansionChecklistCsv } from '../expansion-checklist.js';
import { normalizeMilestone, normalizeMilestoneList, findMilestone, milestoneCsv } from '../growth-milestone.js';
import { normalizeGrowthFundingNote, normalizeGrowthFundingList, findGrowthFundingNote, growthFundingSources, validGrowthFundingDate } from '../growth-funding.js';
const allTicks = () => EXPANSION_STEP_IDS.map((id) => ({ stepId: id, completed: true, date: '2026-03-01', by: 'Owner' }));
const ms = (o = {}) => ({ id: 'GM-1', milestone: 'Alpha goal', target: '250 customers', current: '', linkedCount: '', order: 1, status: 'not-started', note: '', ...o });
const fn = (o = {}) => ({ id: 'GF-1', date: '2026-11-02', amount: 5000, source: 'Shop cash', runningTotal: 5000, ...o });
const getter = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } }); return obj; };
// 1
test('expansion punctuated/fullwidth placeholder area, note and by refused', () => {
  assert.equal(buildExpansionChecklist('(none)', allTicks(), 'go'), null);
  assert.equal(buildExpansionChecklist('ｎｏｎｅ', allTicks(), 'go'), null);
  assert.equal(buildExpansionChecklist('Bani', allTicks(), 'N/A.').ready, false);
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, by: '(unknown)' }).by, null);
});
// 2
test('expansion slash/dot tick date normalised, impossible date still refused', () => {
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '2026/03/05' }).date, '2026-03-05');
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '2026.03.05' }).date, '2026-03-05');
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '2026/02/30' }).date, null);
});
// 3
test('expansion control/SHY/tatweel/ALM stripped, NBSP area never duplicates', () => {
  assert.equal(buildExpansionChecklist('Bani', [], 'go').area, 'Bani');
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, by: 'Ow­ner' }).by, 'Owner');
  assert.equal(normalizeExpansionChecklists([{ area: 'Bani Town', ticks: [] }, { area: 'Bani Town', ticks: allTicks(), note: 'go' }]).length, 1);
});
// 4
test('expansion throwing-getter tick/row refused, never crash', () => {
  assert.equal(normalizeExpansionTick(getter({ stepId: 'survey', completed: true }, 'by')), null);
  assert.equal(normalizeExpansionChecklists([getter({ ticks: [] }, 'area'), { area: 'Bani', ticks: [] }]).length, 1);
});
// 5
test('expansion deleted/archived checklist row dropped, false-string stays', () => {
  assert.equal(normalizeExpansionChecklists([{ area: 'Bani', ticks: [], deleted: true }]).length, 0);
  assert.equal(normalizeExpansionChecklists([{ area: 'Bani', ticks: [], status: '(archived)' }]).length, 0);
  assert.equal(normalizeExpansionChecklists([{ area: 'Bani', ticks: [], deleted: 'false' }]).length, 1);
});
// 6
test('expansion absurd tick year refused', () => {
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '9999-03-05' }).date, null);
  assert.equal(normalizeExpansionTick({ stepId: 'survey', completed: true, date: '1800-03-05' }).date, null);
});
// 7
test('expansion CSV pipe/percent formula guard', () => {
  const csv = expansionChecklistCsv([{ area: '|cmd', ticks: [], note: '%cmd' }]);
  assert.ok(!/(^|\n)\|cmd/.test(csv) && !csv.includes(',%cmd'), csv);
});
// 8
test('milestone punctuated/fullwidth placeholder refused or emptied', () => {
  assert.equal(normalizeMilestone(ms({ id: '(none)' })), null);
  assert.equal(normalizeMilestone(ms({ milestone: 'N/A.' })), null);
  assert.equal(normalizeMilestone(ms({ target: 'ｔｂｄ' })), null);
  assert.equal(normalizeMilestone(ms({ note: '(tbd)' })).note, '');
});
// 9
test('milestone control/SHY/tatweel stripped from text', () => {
  assert.equal(normalizeMilestone(ms({ milestone: 'Alpha' })).milestone, 'Alpha');
  assert.equal(normalizeMilestone(ms({ note: 'goـod' })).note, 'good');
});
// 10
test('milestone throwing-getter refused, never crash', () => {
  assert.equal(normalizeMilestone(getter(ms(), 'note')), null);
  assert.equal(normalizeMilestoneList([getter(ms(), 'target'), ms({ id: 'GM-2' })]).length, 1);
});
// 11
test('milestone deleted/archived dropped, false-string stays', () => {
  assert.equal(normalizeMilestoneList([ms({ archived: true })]).length, 0);
  assert.equal(normalizeMilestoneList([ms({ status: 'deleted.' })]).length, 0);
  assert.equal(normalizeMilestoneList([ms({ deleted: 'false' })]).length, 1);
});
// 12
test('milestone canonical duplicate id first spelling kept, find matches canonically', () => {
  const list = normalizeMilestoneList([ms(), ms({ id: 'gm-01', milestone: 'Forged' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'GM-1');
  assert.equal(findMilestone([ms()], 'gm-01').id, 'GM-1');
});
// 13
test('milestone punctuated/fullwidth status folds to canonical', () => {
  assert.equal(normalizeMilestone(ms({ status: 'Done.' })).status, 'done');
  assert.equal(normalizeMilestone(ms({ status: 'ｄｏｎｅ' })).status, 'done');
});
// 14
test('funding punctuated/fullwidth placeholder id/source refused', () => {
  assert.equal(normalizeGrowthFundingNote(fn({ id: '(none)' })), null);
  assert.equal(normalizeGrowthFundingNote(fn({ source: 'N/A.' })), null);
  assert.equal(normalizeGrowthFundingNote(fn({ source: 'ｎｏｎｅ' })), null);
});
// 15
test('funding slash/dot date normalised, absurd year refused', () => {
  assert.equal(normalizeGrowthFundingNote(fn({ date: '2026/11/02' })).date, '2026-11-02');
  assert.equal(validGrowthFundingDate('2026.11.02'), true);
  assert.equal(normalizeGrowthFundingNote(fn({ date: '9999-11-02' })), null);
});
// 16
test('funding control/ALM stripped, NBSP source never duplicates', () => {
  assert.equal(normalizeGrowthFundingNote(fn({ source: 'Shop cash' })).source, 'Shop cash');
  assert.equal(growthFundingSources([fn(), fn({ id: 'GF-2', source: 'Shop cash' })]).length, 1);
});
// 17
test('funding throwing-getter refused, never crash', () => {
  assert.equal(normalizeGrowthFundingNote(getter(fn(), 'source')), null);
  assert.equal(normalizeGrowthFundingList([getter(fn(), 'amount'), fn({ id: 'GF-2' })]).length, 1);
});
// 18
test('funding deleted/archived dropped, false-string stays', () => {
  assert.equal(normalizeGrowthFundingList([fn({ deleted: true })]).length, 0);
  assert.equal(normalizeGrowthFundingList([fn({ status: '(archived)' })]).length, 0);
  assert.equal(normalizeGrowthFundingList([fn({ deleted: 'false' })]).length, 1);
});
// 19
test('funding canonical duplicate id first spelling kept, find matches canonically', () => {
  const list = normalizeGrowthFundingList([fn(), fn({ id: 'gf-01', amount: 9, runningTotal: 9 })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'GF-1');
  assert.equal(findGrowthFundingNote([fn()], 'gf-01').id, 'GF-1');
});
// 20
test('funding lakh-grouped and plus-signed whole rupees accepted, junk refused', () => {
  const note = normalizeGrowthFundingNote(fn({ amount: '5,000', runningTotal: '+5,000' }));
  assert.equal(note.amount, 5000);
  assert.equal(note.runningTotal, 5000);
  assert.equal(normalizeGrowthFundingNote(fn({ amount: '5,00x' })), null);
});
