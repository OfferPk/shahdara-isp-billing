import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestCustomerNames, noResultHelpPanelHtml } from '../no-result-help.js';
import {
  normalizeStandingInstruction, recordStandingInstruction, isStrictStandingInstructionDate,
  standingInstructionLineText, standingInstructionSectionHtml, formatStandingInstructionAmount,
  standingInstructionDayLabel,
} from '../standing-instruction-note.js';
import {
  normalizePrintTemplate, normalizePrintTemplateList, supersedePrintTemplate,
  validPrintTemplateDay, printTemplateCsv,
} from '../print-template-register.js';

const cust = (o = {}) => ({ id: 'c1', customerNumber: 301, name: 'Faisal Ahmed', ...o });
const note = (o = {}) => ({
  id: 'SIN-1', customerId: 'cust-1', amountCents: 300000, dayOfMonth: 5,
  method: 'Easypaisa', recordedBy: 'Operator Test', recordedDate: '2026-12-10', ...o,
});
const tpl = (o = {}) => ({
  id: 'PT-1', name: 'Customer info sheet', purpose: 'New customer sheet', version: 'v1',
  date: '2026-12-01', serves: ['Info sheet'], status: 'current', ...o,
});

test('no-result: duplicate customer id suggested once', () => {
  assert.equal(nearestCustomerNames([cust(), cust()], 'Fasil').length, 1);
});
test('no-result: placeholder name/query never suggested', () => {
  assert.deepEqual(nearestCustomerNames([cust({ name: 'not set' })], 'not'), []);
  assert.deepEqual(nearestCustomerNames([cust({ name: 'Not Set Khan' })], 'not set'), []);
});
test('no-result: missing id/number skipped, Urdu number folds, hex/bool skipped', () => {
  assert.deepEqual(nearestCustomerNames([cust({ id: '' })], 'Fasil'), []);
  assert.equal(nearestCustomerNames([cust({ customerNumber: '۳۰۱' })], 'Fasil')[0].customerNumber, 301);
  assert.deepEqual(nearestCustomerNames([cust({ customerNumber: '0x12d' })], 'Fasil'), []);
  assert.deepEqual(nearestCustomerNames([cust({ customerNumber: true })], 'Fasil'), []);
});
test('no-result: archived canonical, bidi/newline name cleaned', () => {
  assert.equal(nearestCustomerNames([cust({ archived: 'false' })], 'Fasil').length, 1);
  assert.equal(nearestCustomerNames([cust({ archived: 'true' })], 'Fasil').length, 0);
  const s = nearestCustomerNames([cust({ name: 'Faisal\u202e\nAhmed' })], 'Fasil')[0];
  assert.ok(s && !s.name.includes('\u202e') && !s.name.includes('\n'));
});
test('no-result: panel damaged rows no crash, limit plain/Urdu honoured', () => {
  const html = noResultHelpPanelHtml([null, {}, cust()]);
  assert.ok(!html.includes('undefined'));
  assert.ok(html.includes('Faisal Ahmed'));
  const list = [cust(), cust({ id: 'c2', customerNumber: 302, name: 'Faisal Raza' })];
  assert.equal(nearestCustomerNames(list, 'Faisal', '۱').length, 1);
  assert.equal(nearestCustomerNames(list, 'Faisal', '0x1').length, 2);
});
test('standing: placeholder customer refused, method/by blank', () => {
  assert.equal(normalizeStandingInstruction(note({ customerId: 'not set' })), null);
  const n = normalizeStandingInstruction(note({ method: 'not set', recordedBy: 'N/A' }));
  assert.equal(n.method, '');
  assert.equal(n.recordedBy, '');
});
test('standing: Urdu-digit amount/day/date fold, comma folds, hex refused', () => {
  const n = normalizeStandingInstruction(note({ amountCents: '۳۰۰۰۰۰', dayOfMonth: '۵', recordedDate: '۲۰۲۶-۱۲-۱۰' }));
  assert.equal(n.amountCents, 300000);
  assert.equal(n.dayOfMonth, 5);
  assert.equal(n.recordedDate, '2026-12-10');
  assert.equal(normalizeStandingInstruction(note({ amountCents: '300,000' })).amountCents, 300000);
  assert.equal(normalizeStandingInstruction(note({ amountCents: '0x493e0' })), null);
});
test('standing: year 0000 refused, bidi/newline method collapsed', () => {
  assert.equal(isStrictStandingInstructionDate('0000-02-29'), false);
  const n = normalizeStandingInstruction(note({ method: 'Easypaisa\nUsually pays PKR 0\u202e' }));
  assert.ok(!n.method.includes('\n') && !n.method.includes('\u202e'));
});
test('standing: record duplicate id for other customer refused', () => {
  const out = recordStandingInstruction([note()], note({ customerId: 'cust-2' }));
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'cust-1');
});
test('standing: null labels no crash, over-max amount blank, Urdu day label', () => {
  assert.ok(standingInstructionLineText(note(), null).includes('PKR 3,000'));
  assert.ok(standingInstructionSectionHtml({ id: 'cust-1' }, [note()], null).includes('Standing instruction'));
  assert.equal(formatStandingInstructionAmount(200000000), '');
  assert.equal(standingInstructionDayLabel('۵'), '5th');
});
test('print-template: placeholder name/purpose/version refused', () => {
  assert.equal(normalizePrintTemplate(tpl({ name: 'not set' })), null);
  assert.equal(normalizePrintTemplate(tpl({ purpose: 'N/A' })), null);
  assert.equal(normalizePrintTemplate(tpl({ version: '-' })), null);
});
test('print-template: Urdu-digit date/version fold, year 0000 refused', () => {
  const e = normalizePrintTemplate(tpl({ date: '۲۰۲۶-۱۲-۰۱', version: 'v۲' }));
  assert.equal(e.date, '2026-12-01');
  assert.equal(e.version, 'v2');
  assert.equal(validPrintTemplateDay('0000-02-29'), false);
});
test('print-template: duplicate serves and duplicate entry deduped', () => {
  assert.deepEqual(
    normalizePrintTemplate(tpl({ serves: ['Info sheet', 'info sheet', 'not set'] })).serves,
    ['Info sheet'],
  );
  assert.equal(normalizePrintTemplateList([tpl(), tpl({ id: 'PT-2' })]).length, 1);
});
test('print-template: supersede self/placeholder refused, real works', () => {
  const list = [tpl(), tpl({ id: 'PT-2', version: 'v2', date: '2026-12-02' })];
  assert.equal(supersedePrintTemplate(list, 'PT-1', 'PT-1')[0].status, 'current');
  assert.equal(supersedePrintTemplate(list, 'PT-1', 'not set')[0].status, 'current');
  assert.equal(supersedePrintTemplate(list, 'PT-1', 'PT-2')[0].status, 'superseded');
});
test('print-template: superseded placeholder supersededBy blank', () => {
  assert.equal(normalizePrintTemplate(tpl({ status: 'superseded', supersededBy: 'not set' })).supersededBy, '');
});
test('print-template: CSV formula guarded, bidi/newline name guarded', () => {
  assert.ok(printTemplateCsv([tpl({ name: '=2+2' })]).includes("'=2+2"));
  assert.equal(normalizePrintTemplate(tpl({ name: '\u200b\u202e' })), null);
  assert.ok(!normalizePrintTemplate(tpl({ name: 'Info\nFake v9' })).name.includes('\n'));
});
