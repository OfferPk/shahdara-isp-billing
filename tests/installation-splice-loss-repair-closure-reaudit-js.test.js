import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../splice-loss.js';
import * as R from '../splice-repair.js';
import * as C from '../fiber-splice-closure.js';

const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter boom'); } });
const loss = (o = {}) => ({ id: 'SL-1', jointRef: 'JNT-A', date: '2026-03-02', loss: '0.25 dB', ...o });
const rep = (o = {}) => ({ id: 'SPL-1', segment: 'Seg A', joint: 'Pole 1', date: '2026-11-01', repairType: 're-splice', ticket: 'T-1', ...o });
const TAT = '\u0640';

test('1 loss fullwidth letters canonical joint, stored shape kept', () => {
  const rows = L.normalizeSpliceLossList([loss({ jointRef: 'ＪＮＴ－Ａ' }), loss({ id: 'SL-2', jointRef: 'JNT-A', date: '2026-03-03' })]);
  assert.equal((L.spliceLossForJoint(rows, 'JNT-A').length === 2
    && L.spliceLossJoints(rows).length === 1 && L.spliceLossJoints(rows)[0] === 'ＪＮＴ－Ａ'
    && L.spliceLossLatest(rows, 'ｊｎｔ-ａ').id === 'SL-2'), true);
});
test('2 loss tatweel canonical joint, Urdu kept', () => {
  const rows = [loss({ jointRef: `JNT${TAT}-A` }), loss({ id: 'SL-2', jointRef: `شاہ${TAT}درہ`, date: '2026-03-03' })];
  assert.equal((L.spliceLossForJoint(rows, 'JNT-A').length === 1
    && L.spliceLossForJoint(rows, 'شاہدرہ').length === 1
    && L.spliceLossJoints(rows).length === 2), true);
});
test('3 loss compound placeholder, single/Urdu kept', () => {
  const r = L.recordSpliceLoss([], loss({ instrument: 'unknown / TBD', technician: 'n.a.' }))[0];
  const s = L.recordSpliceLoss([], loss({ technician: 'a', instrument: 'شاہدرہ' }))[0];
  assert.equal((L.recordSpliceLoss([], loss({ jointRef: 'N/A - unknown' })) === null
    && L.recordSpliceLoss([], loss({ loss: 'n/a (pending)' })) === null
    && r.instrument === '' && r.technician === '' && s.technician === 'a' && s.instrument === 'شاہدرہ'), true);
});
test('4 loss getter optional fallback, core drops alone', () => {
  const opt = getter(loss({ id: 'SL-9' }), 'instrument');
  const core = getter(loss({ id: 'SL-8' }), 'jointRef');
  const gone = getter(loss({ id: 'SL-7' }), 'archived');
  let rows; let ok = true;
  try { rows = L.normalizeSpliceLossList([opt, core, gone, loss()]); } catch { ok = false; }
  assert.equal((ok && rows.length === 2 && rows[0].instrument === '' && rows[1].id === 'SL-1'), true);
});
test('5 loss absurd dB invalid, fullwidth absurd too', () => {
  assert.equal((L.recordSpliceLoss([], loss({ loss: '9999 dB' })) === null
    && L.recordSpliceLoss([], loss({ loss: '９９９９ ｄＢ' })) === null
    && L.recordSpliceLoss([], loss({ loss: '-999 dB' })) === null
    && L.recordSpliceLoss([], loss({ loss: '０．２５ ｄＢ' })) !== null
    && L.recordSpliceLoss([], loss({ loss: '0.25 dB (re-measured)' })) !== null), true);
});
test('6 loss written flag punct/fullwidth status, ambiguous alive', () => {
  assert.equal((L.normalizeSpliceLossList([loss({ archived: 'true.' })]).length === 0
    && L.normalizeSpliceLossList([loss({ deleted: 'yes!' })]).length === 0
    && L.normalizeSpliceLossList([loss({ status: 'ｄｅｌｅｔｅｄ' })]).length === 0
    && L.normalizeSpliceLossList([loss({ status: 'archived / deleted' })]).length === 0
    && L.normalizeSpliceLossList([loss({ archived: 'false.' })]).length === 1
    && L.normalizeSpliceLossList([loss({ archived: 'maybe' })]).length === 1
    && L.normalizeSpliceLossList([loss({ status: 'not-deleted' })]).length === 1), true);
});
test('7 loss canonical id suffix zeros, csv fullwidth formula', () => {
  const rows = L.normalizeSpliceLossList([loss({ id: 'SL-01' }), loss({ id: 'SL-1', date: '2026-03-03' })]);
  const csv = L.spliceLossCsv([loss({ jointRef: '＝cmd', instrument: '＋x' })]);
  assert.equal((rows.length === 1 && rows[0].id === 'SL-01'
    && L.findSpliceLoss(rows, 'sl-1').id === 'SL-01'
    && L.recordSpliceLoss(rows, loss({ id: 'ｓｌ-１' })) === null
    && csv.includes("'＝cmd") && csv.includes("'＋x")), true);
});
test('8 repair fullwidth segment/joint/type canonical', () => {
  const r = R.normalizeSpliceRepairRecord(rep({ segment: 'Ｓｅｇ Ａ', joint: 'Ｐｏｌｅ １', repairType: 'ｒｅ－ｓｐｌｉｃｅ' }));
  assert.equal((r.repairType === 're-splice' && R.jointRepeatCount([r], 'Seg A', 'Pole 1') === 1
    && R.jointsForSegment([r], 'seg a').length === 1), true);
});
test('9 repair tatweel canonical pair, segment joints dedupe', () => {
  const rows = [rep({ segment: `Seg${TAT} A`, joint: `Pole${TAT} 1` }), rep({ id: 'SPL-2', joint: 'Pole 1', date: '2026-11-02' })];
  assert.equal((R.jointRepeatCount(rows, 'Seg A', 'Pole 1') === 2
    && R.jointsForSegment(rows, 'Seg A').length === 1
    && R.jointsForSegment(rows, 'Seg A')[0].count === 2), true);
});
test('10 repair compound placeholder, single/Urdu kept', () => {
  const r = R.normalizeSpliceRepairRecord(rep({ ticket: 'unknown - n/a' }));
  const s = R.normalizeSpliceRepairRecord(rep({ ticket: 'n', segment: 'شاہدرہ' }));
  assert.equal((R.normalizeSpliceRepairRecord(rep({ segment: 'N/A / unknown' })) === null
    && R.normalizeSpliceRepairRecord(rep({ joint: 'not available' })) === null
    && r.ticket === '' && s.ticket === 'n' && s.segment === 'شاہدرہ'), true);
});
test('11 repair getter optional fallback, core drops alone', () => {
  const opt = getter(rep({ id: 'SPL-9' }), 'ticket');
  const core = getter(rep({ id: 'SPL-8' }), 'segment');
  const gone = getter(rep({ id: 'SPL-7' }), 'deleted');
  let rows; let ok = true;
  try { rows = R.normalizeSpliceRepairList([opt, core, gone, rep()]); } catch { ok = false; }
  assert.equal((ok && rows.length === 2 && rows[0].ticket === '' && rows[1].id === 'SPL-1'), true);
});
test('12 repair written flag punct/fullwidth status, ambiguous alive', () => {
  assert.equal((R.normalizeSpliceRepairList([rep({ archived: 'true.' })]).length === 0
    && R.normalizeSpliceRepairList([rep({ status: 'ａｒｃｈｉｖｅｄ' })]).length === 0
    && R.normalizeSpliceRepairList([rep({ status: 'deleted / archived' })]).length === 0
    && R.normalizeSpliceRepairList([rep({ archived: 'false.' })]).length === 1
    && R.normalizeSpliceRepairList([rep({ archived: 'maybe' })]).length === 1
    && R.normalizeSpliceRepairList([rep({ status: 'not archived' })]).length === 1), true);
});
test('13 repair canonical id suffix zeros, csv fullwidth formula', () => {
  const rows = R.normalizeSpliceRepairList([rep({ id: 'SPL-01' }), rep({ id: 'SPL-1', date: '2026-11-02' })]);
  const csv = R.spliceRepairCsv([rep({ segment: '＝cmd', ticket: '＠x' })]);
  assert.equal((rows.length === 1 && rows[0].id === 'SPL-01'
    && R.findSpliceRepairRecord(rows, 'spl-1').id === 'SPL-01'
    && R.upsertSpliceRepairRecord(rows, rep({ id: 'ｓｐｌ-１' })).length === 1
    && csv.includes("'＝cmd") && csv.includes("'＠x")), true);
});
test('14 repair summary canonical segment/joint counts, fullwidth date hyphen', () => {
  const rows = [rep({ segment: 'Ｓｅｇ Ａ', joint: 'Ｐｏｌｅ １' }), rep({ id: 'SPL-2', date: '２０２６－１１－０２' })];
  assert.equal((R.validSpliceRepairDate('２０２６－１１－０１') === '2026-11-01'
    && R.spliceRepairSummaryText(rows) === '2 repairs across 1 joint location in 1 segment.'), true);
});
test('15 closure fullwidth id/type assign canonical', () => {
  const [cl] = C.sanitizeSpliceClosures([{ closureId: 'ＪＣ－０１', cores: [{ core: 1, targetType: 'ｓｐｌｉｔｔｅｒ', targetRef: 'DB-01' }] }]);
  const a = C.assignCore([cl], 'ｊｃ-１', '２', 'ｐｏｎ', 'PON 1');
  assert.equal((cl.closureId === 'JC-01' && cl.cores[0].targetType === 'splitter'
    && a[0].cores[1].targetType === 'pon' && C.closureCoreSummary(a[0]).assigned === 2), true);
});
test('16 closure compound placeholder, single/Urdu kept, tatweel name', () => {
  const [cl] = C.sanitizeSpliceClosures([{ closureId: 'JC-01', name: 'unknown / n/a', landmark: 'not available', cores: [{ core: 1, targetType: 'splitter', targetRef: 'TBD - unknown' }, { core: 2, targetType: 'pon', targetRef: 'a' }] }]);
  const [u] = C.sanitizeSpliceClosures([{ closureId: 'JC-02', name: `شاہ${TAT}درہ` }]);
  assert.equal((cl.name === '' && cl.landmark === '' && cl.cores[0].targetRef === '' && cl.cores[1].targetRef === 'a'
    && C.closureDisplayName(cl) === 'JC-01' && C.closureDisplayName(u) === `شاہ${TAT}درہ`), true);
});
test('17 closure getter optional/core drops alone, cores getter spare', () => {
  const badName = getter({ closureId: 'JC-01' }, 'name');
  const badCores = getter({ closureId: 'JC-02' }, 'cores');
  const badId = getter({}, 'closureId');
  const badRef = { closureId: 'JC-03', cores: [getter({ core: 1, targetType: 'splitter' }, 'targetRef')] };
  let rows; let ok = true;
  try { rows = C.sanitizeSpliceClosures([badName, badCores, badId, badRef]); } catch { ok = false; }
  assert.equal((ok && rows.length === 3 && rows[0].name === '' && rows[1].cores.length === 12
    && rows[2].cores[0].targetType === 'splitter' && rows[2].cores[0].targetRef === ''), true);
});
test('18 closure written flag punct/fullwidth status, ambiguous alive', () => {
  assert.equal((C.sanitizeSpliceClosures([{ closureId: 'JC-01', archived: 'true.' }]).length === 0
    && C.sanitizeSpliceClosures([{ closureId: 'JC-01', status: 'ｄｅｌｅｔｅｄ' }]).length === 0
    && C.sanitizeSpliceClosures([{ closureId: 'JC-01', archived: 'false.' }]).length === 1
    && C.sanitizeSpliceClosures([{ closureId: 'JC-01', archived: 'maybe' }]).length === 1
    && C.sanitizeSpliceClosures([{ closureId: 'JC-01', status: 'not deleted' }]).length === 1), true);
});
test('19 closure fullwidth stamp normalized, absurd stamp rejected', () => {
  const [cl] = C.sanitizeSpliceClosures([{ closureId: 'JC-01', createdAt: '２０２６-１１-０１Ｔ１０：００：００Ｚ', updatedAt: '2026-11-01T99:99:00Z' }]);
  assert.equal((cl.createdAt === '2026-11-01T10:00:00Z' && cl.updatedAt === ''), true);
});
test('20 closure next-id cap no duplicate, getter options/storage safe', () => {
  const full = [{ closureId: 'JC-01' }, { closureId: 'JC-999999' }];
  const added = C.addSpliceClosure(full, getter({}, 'name'), '2026-11-01T10:00:00Z');
  const card = C.buildSplicerFieldCardText({ closureId: 'JC-01', cores: [{ core: 1, targetType: 'ｓｐｌｉｔｔｅｒ', targetRef: 'unknown / n/a' }] }, getter({}, 'lang'));
  let saved; let ok = true;
  const store = { _v: '', getItem() { return this._v; }, setItem(k, v) { this._v = v; } };
  try { saved = C.saveSpliceClosures([getter({ closureId: 'JC-05' }, 'name')], store); } catch { ok = false; }
  assert.equal((C.nextClosureId(full) === '' && added.length === 2
    && (card.includes('jcmap_type_splitter') || card.includes('Splitter')) && !card.includes('unknown')
    && ok && saved === true && C.loadSpliceClosures(store)[0].closureId === 'JC-05'), true);
});
