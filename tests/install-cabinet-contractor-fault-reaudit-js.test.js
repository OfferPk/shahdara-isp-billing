// Installation cabinet-access / contractor-visit / fault-revisit
// JS re-audit batch. Pattern-fake data only; no real customer data.
// One pin per numbered fix in the PR (20 fixes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cab from '../cabinet-access.js';
import * as con from '../contractor-visit.js';
import * as fr from '../fault-revisit.js';

const C = (o = {}) => ({ id: 'CA-1', cabinet: 'Cabinet 12', date: '2026-11-01', openedBy: 'Fake One', reason: 'splice fake', lockedAgain: true, annotations: [], ...o });
const V = (o = {}) => ({ id: 'CV-1', contractor: 'Fake Tech', date: '2026-11-01', job: 'splice fake', customer: 'Fake Cust', segment: 'Seg Fake', workDone: 'did fake work', chargeCents: 150000, corrections: [], ...o });
const F = (o = {}) => ({ id: 'FR-1', segment: 'SEG-A', date: '2026-11-01', customer: 'Fake Cust', ...o });

test('1 cabinet gone status/flag variants excluded, negation kept', () => {
  assert.equal(cab.normalizeCabinetAccessList([C({ status: 'deleted' }), C({ id: 'CA-2', archived: 'y' }), C({ id: 'CA-3', deleted: 'on' })]).length, 0);
  assert.equal(cab.normalizeCabinetAccessList([C({ status: 'not deleted' })]).length, 1);
});
test('2 cabinet placeholder punctuation refused', () => {
  assert.equal(cab.normalizeCabinetAccessList([C({ cabinet: 'unknown..' }), C({ id: 'CA-2', openedBy: 'TBD!' }), C({ id: 'CA-3', reason: '---' })]).length, 0);
});
test('3 cabinet getter-throw entry/annotation no crash', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badA = {}; Object.defineProperty(badA, 'date', { get() { throw new Error('x'); } });
  assert.equal(cab.normalizeCabinetAccessList([bad, C({ annotations: [badA] })]).length, 1);
});
test('4 cabinet fullwidth date and id letters fold', () => {
  assert.equal(cab.validCabinetAccessDate('２０２６－１１－０１'), true);
  assert.notEqual(cab.findCabinetAccess([C()], 'ＣＡ-１'), null);
  assert.equal(cab.normalizeCabinetAccessList([C({ date: '２０２６－１１－０１' })])[0].date, '2026-11-01');
});
test('5 cabinet locked-again punctuation/on variants, negation false', () => {
  assert.ok(cab.normalizeCabinetAccessList([C({ lockedAgain: 'Yes!' }), C({ id: 'CA-2', lockedAgain: 'on' }), C({ id: 'CA-3', lockedAgain: 'locked.' })]).every((r) => r.lockedAgain));
  assert.equal(cab.normalizeCabinetAccessList([C({ lockedAgain: 'not locked' })])[0].lockedAgain, false);
});
test('6 cabinet reference variants are one cabinet', () => {
  assert.equal(cab.cabinetAccessByCabinet([C({ cabinet: 'Cabinet #12' }), C({ id: 'CA-2', cabinet: 'CABINET-12' })], 'cabinet 012').length, 2);
  assert.equal(cab.cabinetAccessCabinets([C({ cabinet: 'Cabinet #12' }), C({ id: 'CA-2', cabinet: 'cabinet 012' })]).length, 1);
});
test('7 cabinet id case-insensitive dedupe/find/remove', () => {
  assert.equal(cab.normalizeCabinetAccessList([C(), C({ id: 'ca-1', reason: 'other fake' })]).length, 1);
  assert.notEqual(cab.findCabinetAccess([C()], 'ca-1'), null);
  assert.equal(cab.removeCabinetAccess([C()], 'ca-1').length, 0);
});
test('8 cabinet annotation latest is the max date', () => {
  assert.ok(cab.cabinetAccessText(C({ annotations: [{ date: '2026-11-10', note: 'later fake' }, { date: '2026-11-05', note: 'earlier fake' }] })).includes('latest 2026-11-10'));
});
test('9 contractor gone variants excluded, negation kept', () => {
  assert.equal(con.normalizeContractorVisitList([V({ status: 'deleted' }), V({ id: 'CV-2', archived: 'y' }), V({ id: 'CV-3', deleted: 'on' })]).length, 0);
  assert.equal(con.normalizeContractorVisitList([V({ status: 'not deleted' })]).length, 1);
});
test('10 contractor placeholder refused/cleared', () => {
  assert.equal(con.normalizeContractorVisitList([V({ contractor: 'unknown..' }), V({ id: 'CV-2', job: 'TBD!' })]).length, 0);
  assert.equal(con.normalizeContractorVisitList([V({ customer: 'unknown..' })])[0].customer, '');
  assert.equal(con.normalizeContractorVisitList([V({ customer: 'unknown..', segment: '---' })]).length, 0);
});
test('11 contractor getter-throw visit/correction no crash', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badC = {}; Object.defineProperty(badC, 'date', { get() { throw new Error('x'); } });
  assert.equal(con.normalizeContractorVisitList([bad, V({ corrections: [badC] })]).length, 1);
});
test('12 contractor fullwidth date/charge/id fold', () => {
  assert.equal(con.validContractorVisitDate('２０２６－１１－０１'), true);
  assert.equal(con.normalizeContractorVisitList([V({ chargeCents: undefined, charge: '３０００' })])[0].chargeCents, 300000);
  assert.notEqual(con.findContractorVisit([V()], 'ＣＶ-１'), null);
});
test('13 contractor id case-insensitive dedupe/find/remove', () => {
  assert.equal(con.normalizeContractorVisitList([V(), V({ id: 'cv-1', workDone: 'other fake' })]).length, 1);
  assert.notEqual(con.findContractorVisit([V()], 'cv-1'), null);
  assert.equal(con.removeContractorVisit([V()], 'cv-1').length, 0);
});
test('14 contractor lakh-grouped charge reads true', () => {
  assert.equal(con.normalizeContractorVisitList([V({ chargeCents: undefined, charge: '1,50,000' })])[0].chargeCents, 15000000);
});
test('15 fault gone variants excluded, negation kept', () => {
  assert.equal(fr.normalizeFaultRevisitList([F({ status: 'deleted' }), F({ id: 'FR-2', archived: 'y' }), F({ id: 'FR-3', deleted: 'on' })]).length, 0);
  assert.equal(fr.normalizeFaultRevisitList([F({ status: 'not deleted' })]).length, 1);
});
test('16 fault placeholder segment refused, customer cleared', () => {
  assert.equal(fr.normalizeFaultRevisitList([F({ segment: 'unknown..' })]).length, 0);
  assert.equal(fr.normalizeFaultRevisitList([F({ customer: 'TBD!' })])[0].customer, '');
});
test('17 fault getter-throw row/pattern no crash', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badP = {}; Object.defineProperty(badP, 'segment', { get() { throw new Error('x'); } });
  assert.equal(fr.normalizeFaultRevisitList([bad, F()]).length, 1);
  assert.equal(fr.faultRevisitPatternText(badP), 'No pattern to show.');
});
test('18 fault fullwidth date/segment fold', () => {
  assert.equal(fr.validFaultRevisitDate('２０２６－１１－０１'), true);
  assert.equal(fr.faultRevisitPattern([F()], 'ＳＥＧ-Ａ', '2026-11-01', '2026-11-30').count, 1);
  assert.equal(fr.normalizeFaultRevisitList([F({ date: '２０２６－１１－０１' })]).length, 1);
});
test('19 fault id case and segment punctuation identity', () => {
  assert.equal(fr.normalizeFaultRevisitList([F(), F({ id: 'fr-1', date: '2026-11-02' })]).length, 1);
  assert.equal(fr.faultRevisitSegments([F(), F({ id: 'FR-2', segment: 'SEG_A', date: '2026-11-02' })]).length, 1);
  assert.equal(fr.faultRevisitPattern([F(), F({ id: 'FR-2', segment: 'SEG_A', date: '2026-11-02', customer: 'Fake Two' })], 'SEG-A', '2026-11-01', '2026-11-30').count, 2);
});
test('20 fault forged pattern customers/repeat cleaned', () => {
  const t = fr.faultRevisitPatternText({ segment: 'SEG-A', count: 1, dates: ['2026-11-01'], customers: ['Fake Cust', 'fake cust', 'unknown..'], repeat: true });
  assert.ok(t.includes(': 1 fault'));
  assert.ok(!t.includes('Revisit pattern'));
  assert.equal((t.match(/Fake Cust/g) || []).length, 1);
  assert.ok(!t.includes('unknown'));
});
