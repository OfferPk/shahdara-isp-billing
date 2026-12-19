import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeContractorVisitList } from '../contractor-visit.js';
import { normalizeFaultRevisitList, faultRevisitPatterns, faultRevisitPattern, faultRevisitPatternText, faultRevisitHtml, faultRevisitCsv } from '../fault-revisit.js';
import { normalizeRevisitAuthorisationList, recordRevisitAuthorisation, supersedeRevisitAuthorisation, findRevisitAuthorisation, removeRevisitAuthorisation, revisitAuthorisationText, revisitAuthorisationCsv, revisitAuthorisationsForJob } from '../revisit-authorisation.js';

const cv = { id: 'v1', contractor: 'Fake Tech', date: '2026-12-01', job: 'Splice', segment: 'Seg A', workDone: 'Joined fibre', charge: 3000 };
const rn = { id: 'n1', jobRef: 'JOB-1', reason: 'Still down', authorisedBy: 'Fake Owner', dateAuthorised: '2026-12-01', workAllowed: 'Replace drop' };

test('1 contractor deleted/archived visits excluded', () => {
  assert.equal(normalizeContractorVisitList([{ ...cv, deleted: true }, { ...cv, id: 'v2', archived: true }]).length, 0);
});
test('2 contractor chargeCents text (Urdu digits) read true', () => {
  assert.equal(normalizeContractorVisitList([{ ...cv, chargeCents: '۳۰۰۰۰۰' }])[0].chargeCents, 300000);
});
test('3 contractor charge over 2 decimals not rounded up', () => {
  assert.equal(normalizeContractorVisitList([{ ...cv, charge: '3000.999' }])[0].chargeCents, null);
  assert.equal(normalizeContractorVisitList([{ ...cv, charge: 10.999 }])[0].chargeCents, null);
});
test('4 contractor whitespace collapsed, correction dup merged', () => {
  const out = normalizeContractorVisitList([{ ...cv, job: ' Splice  joint ', corrections: [{ date: '2026-12-02', note: 'extra  part' }, { date: '2026-12-02', note: 'extra part' }] }])[0];
  assert.equal(out.job, 'Splice joint');
  assert.equal(out.corrections.length, 1);
});
test('5 fault Urdu-digit dates and period accepted', () => {
  assert.equal(normalizeFaultRevisitList([{ id: 'f1', segment: 'Seg A', date: '۲۰۲۶-۱۲-۰۱' }])[0].date, '2026-12-01');
  assert.equal(faultRevisitPatterns([{ id: 'f1', segment: 'Seg A', date: '2026-12-01' }], '۲۰۲۶-۱۲-۰۱', '۲۰۲۶-۱۲-۳۱').length, 1);
});
test('6 fault numeric id kept as text', () => {
  assert.equal(normalizeFaultRevisitList([{ id: 7, segment: 'Seg A', date: '2026-12-01' }])[0].id, '7');
});
test('7 fault deleted/archived rows excluded', () => {
  assert.equal(normalizeFaultRevisitList([{ id: '1', segment: 'S', date: '2026-12-01', deleted: true }, { id: '2', segment: 'S', date: '2026-12-01', archived: true }]).length, 0);
});
test('8 fault whitespace segment variants are one segment', () => {
  assert.equal(faultRevisitPatterns([{ id: '1', segment: 'Seg  A', date: '2026-12-01' }, { id: '2', segment: 'Seg A', date: '2026-12-02' }], '2026-12-01', '2026-12-31').length, 1);
});
test('9 fault duplicate content under new id counted once', () => {
  assert.equal(faultRevisitPattern([{ id: '1', segment: 'Seg A', date: '2026-12-01', customer: 'Fake One' }, { id: '2', segment: 'seg a', date: '2026-12-01', customer: 'fake one' }], 'Seg A', '2026-12-01', '2026-12-31').count, 1);
});
test('10 fault malformed pattern text/html guarded, quote escaped', () => {
  assert.match(faultRevisitPatternText({ segment: 'Seg A', count: 1 }), /Seg A/);
  assert.match(faultRevisitHtml({ segment: "a'b", count: 1 }), /a&#39;b/);
  assert.equal(faultRevisitPatternText(null), 'No pattern to show.');
});
test('11 fault CSV formula guarded and malformed rows safe', () => {
  const csv = faultRevisitCsv([{ segment: '=2+2', count: 1 }, null, { segment: 'Seg A', count: 2, dates: ['2026-12-01'], customers: ['Fake One'], repeat: true }]);
  assert.match(csv, /"'=2\+2"/);
  assert.match(csv, /"Seg A","2"/);
});
test('12 revisit Urdu-digit dates accepted', () => {
  assert.equal(normalizeRevisitAuthorisationList([{ ...rn, dateAuthorised: '۲۰۲۶-۱۲-۰۱' }])[0].dateAuthorised, '2026-12-01');
});
test('13 revisit numeric id find/remove', () => {
  const list = normalizeRevisitAuthorisationList([{ ...rn, id: 5 }]);
  assert.equal(findRevisitAuthorisation(list, 5).id, '5');
  assert.equal(removeRevisitAuthorisation(list, 5).length, 0);
});
test('14 revisit deleted/archived notes excluded', () => {
  assert.equal(normalizeRevisitAuthorisationList([{ ...rn, deleted: true }, { ...rn, id: 'n2', archived: true }]).length, 0);
});
test('15 revisit self/impossible supersede cleared', () => {
  assert.equal(normalizeRevisitAuthorisationList([{ ...rn, supersededBy: 'n1', supersededDate: '2026-12-02' }])[0].supersededBy, '');
  assert.equal(normalizeRevisitAuthorisationList([{ ...rn, supersededBy: 'n2', supersededDate: '2026-11-01' }])[0].supersededDate, '');
});
test('16 revisit superseded text has no empty date', () => {
  assert.match(revisitAuthorisationText({ ...rn, supersededBy: 'n2' }), /Superseded by n2\.$/);
});
test('17 supersede date before old/new note refused', () => {
  const base = normalizeRevisitAuthorisationList([rn]);
  assert.equal(supersedeRevisitAuthorisation(base, 'n1', { ...rn, id: 'n2', dateAuthorised: '2026-12-05' }, '2026-11-01'), base);
  assert.equal(supersedeRevisitAuthorisation(base, 'n1', { ...rn, id: 'n2', dateAuthorised: '2026-12-05' }, '2026-12-03'), base);
});
test('18 record duplicate note content under new id refused', () => {
  assert.equal(recordRevisitAuthorisation([rn], { ...rn, id: 'n2' }).length, 1);
});
test('19 revisit CSV formula guarded', () => {
  assert.match(revisitAuthorisationCsv([{ ...rn, reason: '=2+2' }]), /"'=2\+2"/);
});
test('20 revisit jobRef whitespace collapsed and matched', () => {
  assert.equal(revisitAuthorisationsForJob([{ ...rn, jobRef: 'JOB  1' }], 'JOB 1').length, 1);
});
