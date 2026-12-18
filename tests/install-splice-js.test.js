import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validSpliceLossDate, recordSpliceLoss, normalizeSpliceLossList,
  findSpliceLoss, removeSpliceLoss, spliceLossForJoint, spliceLossJoints,
  spliceLossText, spliceLossCsv,
} from '../splice-loss.js';
import {
  validSpliceRepairDate, normalizeSpliceRepairRecord, normalizeSpliceRepairList,
  findSpliceRepairRecord, jointRepeatCount, spliceRepairCsv, spliceRepairHtml,
} from '../splice-repair.js';
import {
  sanitizeSpliceClosures, assignCore, deleteSpliceClosure, tiaCore,
  formatClosureId, nextClosureId,
} from '../fiber-splice-closure.js';

const loss = (over = {}) => ({ id: 'SL-1', jointRef: 'JNT-A', date: '2026-03-02', loss: '0.25 dB', ...over });
const repair = (over = {}) => ({ id: 'SPL-1', segment: 'Seg A', joint: 'Pole 1', date: '2026-11-01', ...over });

test('1 loss Urdu-digit/padded date normalises, year 0000 refused', () => {
  assert.equal(recordSpliceLoss([], loss({ date: ' ۲۰۲۶-۰۳-۰۲ ' }))[0].date, '2026-03-02');
  assert.equal(validSpliceLossDate('0000-01-01'), false);
});
test('2 loss numeric id accepted as text', () => {
  assert.equal(recordSpliceLoss([], loss({ id: 7 }))[0].id, '7');
});
test('3 loss duplicate id case variant once, find/remove any case', () => {
  const list = normalizeSpliceLossList([loss(), loss({ id: 'sl-1', date: '2026-03-03' })]);
  assert.equal(list.length, 1);
  assert.equal(findSpliceLoss(list, 'SL-1').id, 'SL-1');
  assert.equal(removeSpliceLoss(list, 'sL-1').length, 0);
  assert.equal(recordSpliceLoss(list, loss({ id: 'SL-1' })), null);
});
test('4 loss joint case/double-space variant matches, joints deduped', () => {
  const list = [loss({ jointRef: 'JNT  A' }), loss({ id: 'SL-2', jointRef: 'jnt a' })];
  assert.equal(spliceLossForJoint(list, 'Jnt A').length, 2);
  assert.deepEqual(spliceLossJoints(list), ['JNT A']);
});
test('5 loss deleted/archived rows dropped', () => {
  assert.equal(normalizeSpliceLossList([loss({ deleted: true }), loss({ id: 'SL-2', status: 'archived' })]).length, 0);
});
test('6 loss invisible joint refused, newline forge collapsed', () => {
  assert.equal(recordSpliceLoss([], loss({ jointRef: '\u200b\u200b' })), null);
  assert.ok(!spliceLossText(loss({ jointRef: 'JNT-A\nFake' })).includes('\n'));
});
test('7 loss CSV formula defused', () => {
  assert.ok(spliceLossCsv([loss({ id: '=SL-1' })]).includes("'=SL-1"));
});
test('8 repair Urdu-digit date normalises, year 0000 refused', () => {
  assert.equal(validSpliceRepairDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validSpliceRepairDate('0000-01-01'), null);
});
test('9 repair numeric id/ticket accepted as text', () => {
  const row = normalizeSpliceRepairRecord(repair({ id: 5, ticket: 101 }));
  assert.equal(row.id, '5');
  assert.equal(row.ticket, '101');
});
test('10 repair type case/underscore canonical', () => {
  assert.equal(normalizeSpliceRepairRecord(repair({ repairType: ' Re_Splice ' })).repairType, 're-splice');
  assert.equal(normalizeSpliceRepairRecord(repair({ repairType: 'CLOSURE REPLACED' })).repairType, 'closure-replaced');
});
test('11 repair duplicate id case variant once, find any case', () => {
  const list = normalizeSpliceRepairList([repair(), repair({ id: 'spl-1', date: '2026-11-02' })]);
  assert.equal(list.length, 1);
  assert.equal(findSpliceRepairRecord(list, 'SPL-1').id, 'SPL-1');
});
test('12 repair deleted/archived not counted as repeat', () => {
  assert.equal(jointRepeatCount([repair({ deleted: true })], 'Seg A', 'Pole 1'), 0);
  assert.equal(jointRepeatCount([repair({ status: 'cancelled' })], 'Seg A', 'Pole 1'), 0);
});
test('13 repair segment/joint double-space variant matches', () => {
  assert.equal(jointRepeatCount([repair({ segment: 'Seg  A', joint: 'Pole  1' })], 'seg a', 'pole 1'), 1);
});
test('14 repair CSV formula defused and HTML apostrophe escaped', () => {
  assert.ok(spliceRepairCsv([repair({ id: '@SPL-1' })]).includes("'@SPL-1"));
  const html = spliceRepairHtml([repair({ joint: "Pole '1'" })], 'Seg A', "Pole '1'");
  assert.ok(html.includes('&#39;'));
  assert.ok(!html.includes("Pole '1'"));
});
test('15 closure id canonical jc-1 = JC-01, duplicates once, next id follows', () => {
  const list = sanitizeSpliceClosures([{ closureId: 'jc-1' }, { closureId: 'JC-01' }, { closureId: 'JC-003' }]);
  assert.deepEqual(list.map((c) => c.closureId), ['JC-01', 'JC-03']);
  assert.equal(nextClosureId(list), 'JC-04');
});
test('16 closure boolean core refused, Urdu-digit core accepted, tiaCore bool null', () => {
  const [closure] = sanitizeSpliceClosures([{ closureId: 'JC-01', cores: [
    { core: true, targetType: 'pon', targetRef: 'PON1' },
    { core: '۲', targetType: 'pon', targetRef: 'PON2' },
  ] }]);
  assert.equal(closure.cores[0].targetType, 'spare');
  assert.equal(closure.cores[1].targetRef, 'PON2');
  assert.equal(tiaCore(true), null);
});
test('17 closure target type case/underscore canonical in sanitize and assign', () => {
  const [closure] = sanitizeSpliceClosures([{ closureId: 'JC-01', cores: [
    { core: 1, targetType: 'Splitter', targetRef: 'DB-01' },
    { core: 2, targetType: 'media_converter', targetRef: 'MC-1' },
  ] }]);
  assert.equal(closure.cores[0].targetType, 'splitter');
  assert.equal(closure.cores[1].targetType, 'media-converter');
  const assigned = assignCore([closure], 'jc-1', 3, 'PON', 'PON 1');
  assert.equal(assigned[0].cores[2].targetType, 'pon');
});
test('18 closure duplicate core first wins, not last overwrite', () => {
  const [closure] = sanitizeSpliceClosures([{ closureId: 'JC-01', cores: [
    { core: 1, targetType: 'splitter', targetRef: 'DB-01' },
    { core: 1, targetType: 'pon', targetRef: 'PON1' },
  ] }]);
  assert.equal(closure.cores[0].targetRef, 'DB-01');
});
test('19 closure name/landmark newline+bidi forge collapsed, delete any case form', () => {
  const [closure] = sanitizeSpliceClosures([{ closureId: 'JC-01', name: 'Box\nFake', landmark: 'a\u202eb' }]);
  assert.equal(closure.name, 'Box Fake');
  assert.equal(closure.landmark, 'ab');
  assert.equal(deleteSpliceClosure([closure], 'jc-1').length, 0);
});
test('20 formatClosureId bool/huge guard and garbage stamps dropped', () => {
  assert.equal(formatClosureId(true), 'JC-01');
  assert.equal(formatClosureId(1e21), 'JC-01');
  assert.equal(formatClosureId(130), 'JC-130');
  const [closure] = sanitizeSpliceClosures([{ closureId: 'JC-01', createdAt: 'not-a-date', updatedAt: '2026-11-01T10:00:00Z' }]);
  assert.equal(closure.createdAt, '');
  assert.equal(closure.updatedAt, '2026-11-01T10:00:00Z');
});
