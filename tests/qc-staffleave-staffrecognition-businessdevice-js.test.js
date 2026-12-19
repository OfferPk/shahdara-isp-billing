import test from 'node:test';
import assert from 'node:assert/strict';
import * as sl from '../staff-leave.js';
import * as sr from '../staff-recognition.js';
import * as bd from '../business-device.js';

const ZW = '\u200b\u200c\ufeff';
const lv = (over = {}) => ({ id: 'LV-1', staffMember: 'Worker One', startDate: '2026-11-02', endDate: '2026-11-04', leaveType: 'Annual leave', approver: 'Owner One', status: 'approved', ...over });
const nt = (over = {}) => ({ id: 'SRN-1', staffMember: 'Worker One', achievement: 'Fixed the cut', date: '2026-11-04', recognisedBy: 'Owner One', ...over });
const dv = (over = {}) => ({ id: 'BD-1', kind: 'Phone', makeModel: 'Model X', serial: 'SN-1001', holder: 'Worker One', dateIssued: '2026-01-05', conditionNote: 'Good', dateReturned: '', ...over });

test('L1 leave placeholder/invisible required fields refused', () => {
  assert.equal(sl.normalizeStaffLeave(lv({ staffMember: '---' })), null);
  assert.equal(sl.normalizeStaffLeave(lv({ id: 'N/A' })), null);
  assert.equal(sl.normalizeStaffLeave(lv({ leaveType: ZW })), null);
  assert.equal(sl.normalizeStaffLeave(lv({ approver: 'unknown' })), null);
});
test('L2 leave duplicate id case-variant once; find/remove/record fold', () => {
  assert.equal(sl.normalizeStaffLeaveList([lv(), lv({ id: 'lv-1', leaveType: 'Sick leave' })]).length, 1);
  assert.notEqual(sl.findStaffLeave([lv()], ' lv-1 '), null);
  assert.equal(sl.removeStaffLeave([lv()], 'lv-1').length, 0);
  assert.equal(sl.recordStaffLeave([lv()], lv({ id: 'Lv-1' })).length, 1);
});
test('L3 leave date/month digit fold, invisible strip, year 0000 refused', () => {
  assert.equal(sl.validStaffLeaveDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(sl.validStaffLeaveDate('0000-01-01'), false);
  assert.equal(sl.validStaffLeaveMonth('২০২৬-১১'), true);
  assert.equal(sl.validStaffLeaveMonth('0000-11'), false);
  assert.equal(sl.normalizeStaffLeave(lv({ startDate: '۲۰۲۶-۱۱-۰۲', endDate: `2026-11-04${ZW}` })).startDate, '2026-11-02');
  assert.equal(sl.staffLeaveForMonth([lv()], '۲۰۲۶-۱۱').length, 1);
});
test('L4 leave status bool/numeric/variant fold', () => {
  assert.equal(sl.foldStaffLeaveStatus(true), 'approved');
  assert.equal(sl.foldStaffLeaveStatus(false), 'declined');
  assert.equal(sl.foldStaffLeaveStatus(1), 'approved');
  assert.equal(sl.foldStaffLeaveStatus(0), 'declined');
  assert.equal(sl.foldStaffLeaveStatus('Granted'), 'approved');
  assert.equal(sl.foldStaffLeaveStatus('availed'), 'taken');
  assert.equal(sl.foldStaffLeaveStatus('denied'), 'declined');
  assert.equal(sl.foldStaffLeaveStatus('maybe'), 'pending');
});
test('L5 leave canonical whitespace/bidi staff; query and staff list merge variants', () => {
  assert.equal(sl.normalizeStaffLeave(lv({ staffMember: 'Worker\u202e  One' })).staffMember, 'Worker One');
  assert.equal(sl.staffLeaveForStaff([lv()], 'worker   one').length, 1);
  assert.equal(sl.staffLeaveStaffList([lv(), lv({ id: 'LV-2', staffMember: 'WORKER  ONE' })]).length, 1);
});
test('L6 leave overlapping total days counted once', () => {
  assert.equal(sl.staffLeaveTotalDays([lv(), lv({ id: 'LV-2', startDate: '2026-11-03', endDate: '2026-11-05' })], 'Worker One'), 4);
  assert.equal(sl.staffLeaveTotalDays([lv(), lv({ id: 'LV-2', startDate: '2026-11-10', endDate: '2026-11-10' })], 'Worker One'), 4);
});
test('L7 leave CSV formula cells neutralised', () => {
  const c = sl.staffLeaveCsv([lv({ staffMember: '=cmd', leaveType: '+cmd', approver: '@cmd' })]);
  assert.ok(c.includes('"\'=cmd"') && c.includes('"\'+cmd"') && c.includes('"\'@cmd"'));
  assert.ok(!c.includes('"=cmd"'));
});
test('R8 recognition placeholder/invisible required fields refused', () => {
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ staffMember: '---' })), null);
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ achievement: ZW })), null);
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ recognisedBy: 'N/A' })), null);
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ id: 'unknown' })), null);
});
test('R9 recognition duplicate id case-variant once; find/remove/record fold', () => {
  assert.equal(sr.normalizeStaffRecognitionNoteList([nt(), nt({ id: 'srn-1', achievement: 'Other' })]).length, 1);
  assert.notEqual(sr.findStaffRecognitionNote([nt()], ' srn-1 '), null);
  assert.equal(sr.removeStaffRecognitionNote([nt()], 'SRN-1').length, 0);
  assert.equal(sr.recordStaffRecognitionNote([nt()], nt({ id: 'Srn-1' })).length, 1);
});
test('R10 recognition date digit fold, invisible strip, year 0000 refused', () => {
  assert.equal(sr.validStaffRecognitionDay('২০২৬-১১-০৪'), true);
  assert.equal(sr.validStaffRecognitionDay('0000-01-01'), false);
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ date: `۲۰۲۶-۱۱-۰۴${ZW}` })).date, '2026-11-04');
});
test('R11 recognition canonical whitespace/bidi; query and staff list merge variants', () => {
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ staffMember: 'Worker\u202e  One' })).staffMember, 'Worker One');
  assert.equal(sr.normalizeStaffRecognitionNote(nt({ achievement: 'Fixed\n  the cut' })).achievement, 'Fixed the cut');
  assert.equal(sr.staffRecognitionNotesForStaff([nt()], 'worker   one').length, 1);
  assert.equal(sr.staffRecognitionStaffMembers([nt(), nt({ id: 'SRN-2', staffMember: 'WORKER  ONE' })]).length, 1);
});
test('R12 recognition natural duplicate note once in list and summary', () => {
  assert.equal(sr.normalizeStaffRecognitionNoteList([nt(), nt({ id: 'SRN-2', staffMember: 'worker one', achievement: 'fixed  the cut' })]).length, 1);
  assert.equal(sr.staffRecognitionSummaryText([nt(), nt({ id: 'SRN-2' })]), '1 recognition note for 1 staff member.');
});
test('R13 recognition CSV formula cells neutralised, plain negative exempt', () => {
  const c = sr.staffRecognitionCsv([nt({ achievement: '=cmd', recognisedBy: '@cmd' })]);
  assert.ok(c.includes("'=cmd") && c.includes("'@cmd"));
  assert.ok(!/(^|,)=cmd/m.test(c));
  const c2 = sr.staffRecognitionCsv([nt({ achievement: '-5' })]);
  assert.ok(c2.includes(',-5,') && !c2.includes("'-5"));
});
test('D14 device placeholder required refused, optional placeholder dropped', () => {
  assert.equal(bd.normalizeBusinessDevice(dv({ holder: '---' })), null);
  assert.equal(bd.normalizeBusinessDevice(dv({ kind: ZW })), null);
  assert.equal(bd.normalizeBusinessDevice(dv({ id: 'N/A' })), null);
  assert.equal(bd.normalizeBusinessDevice(dv({ makeModel: '---', serial: 'unknown', conditionNote: ZW })).makeModel, '');
  assert.equal(bd.normalizeBusinessDevice(dv({ serial: 'unknown' })).serial, '');
});
test('D15 device duplicate id case-variant once; find/remove/mark fold', () => {
  assert.equal(bd.normalizeBusinessDeviceList([dv(), dv({ id: 'bd-1', kind: 'Laptop' })]).length, 1);
  assert.notEqual(bd.findBusinessDevice([dv()], ' bd-1 '), null);
  assert.equal(bd.removeBusinessDevice([dv()], 'BD-1').length, 0);
  assert.equal(bd.markBusinessDeviceReturned([dv()], 'bd-1', '2026-03-01')[0].dateReturned, '2026-03-01');
});
test('D16 device date digit fold, invisible strip, year 0000 refused, mark fold', () => {
  assert.equal(bd.isStrictDate('২০২৬-০১-০৫'), true);
  assert.equal(bd.isStrictDate('0000-01-01'), false);
  assert.equal(bd.normalizeBusinessDevice(dv({ dateIssued: `۲۰۲۶-۰۱-۰۵${ZW}` })).dateIssued, '2026-01-05');
  assert.equal(bd.markBusinessDeviceReturned([dv()], 'BD-1', '۲۰۲۶-۰۳-۰۱')[0].dateReturned, '2026-03-01');
});
test('D17 device canonical holder; holder query and list merge variants', () => {
  assert.equal(bd.normalizeBusinessDevice(dv({ holder: 'Worker\u202e  One' })).holder, 'Worker One');
  assert.equal(bd.devicesByHolder([dv()], 'worker   one').length, 1);
  assert.equal(bd.deviceHolders([dv(), dv({ id: 'BD-2', holder: 'WORKER  ONE' })]).length, 1);
});
test('D18 device placeholder/invisible returned date drops to issued', () => {
  assert.notEqual(bd.normalizeBusinessDevice(dv({ dateReturned: '---' })), null);
  assert.equal(bd.normalizeBusinessDevice(dv({ dateReturned: '---' })).dateReturned, '');
  assert.equal(bd.businessDeviceStatus(dv({ dateReturned: ZW })), 'issued');
});
test('D19 device HTML escapes the single-quote entity too', () => {
  assert.ok(bd.businessDeviceHtml(dv({ holder: "O'Brien" })).includes('O&#39;Brien'));
  assert.ok(!bd.businessDeviceHtml(dv({ holder: "O'Brien" })).includes("O'Brien"));
});
test('D20 device CSV formula cells neutralised, plain negative exempt', () => {
  const c = bd.businessDeviceCsv([dv({ holder: '=cmd', kind: '+cmd', serial: '@cmd', conditionNote: '-5' })]);
  assert.ok(c.includes('"\'=cmd"') && c.includes('"\'+cmd"') && c.includes('"\'@cmd"'));
  assert.ok(c.includes('"-5"') && !c.includes('"\'-5"'));
});
